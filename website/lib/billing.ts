import { randomUUID } from "node:crypto";
import { connect } from "./mongodb";
import { billingMode, entitled, identifyPrice, hasCurrentSubscription, isManualTestAccess, prices, sku, type BillingState, type Interval } from "./billing-model";
import { stripe, stripeId, stripeUrl, StripeError } from "./stripe";
import type { Plan } from "./membership";
import type { Account } from "./accounts";
import { appOrigin } from "./email";

const db = async () => (await connect()).db(process.env.MONGODB_DATABASE || "opportunity_tracker");
const states = async () => (await db()).collection<BillingState>("billing");
const accountKey = (companyId:string, mode:string) => mode+":"+companyId;
export async function billingState(companyId:string) {
  const mode=billingMode();
  return mode==="test" || mode==="live" ? (await states()).findOne({_id:accountKey(companyId,mode)}) : null;
}
export async function companyEntitlement(companyId:string) {
  const mode=billingMode();
  const data=await billingState(companyId);
  return {mode,data,active:entitled(data, mode)};
}
function requireMode() {
  const mode=billingMode();
  if(mode!=="test" && mode!=="live") throw new Error("Stripe billing is not configured.");
  return mode;
}
async function locked<T>(companyId:string, work:(state:BillingState, save:(changes:Partial<BillingState>)=>Promise<void>)=>Promise<T>) {
  const mode=requireMode(), col=await states(), id=accountKey(companyId,mode), lock=randomUUID(), now=new Date();
  await col.updateOne({_id:id},{$setOnInsert:{mode}},{upsert:true});
  const result=await col.updateOne({_id:id,$or:[{lockUntil:{$exists:false}},{lockUntil:{$lte:now}}]},{$set:{lock,lockUntil:new Date(Date.now()+180000)}});
  if(!result.modifiedCount) throw new Error("A billing operation is in progress. Try again shortly.");
  const state=await col.findOne({_id:id,lock});
  if(!state) throw new Error("Billing operation unavailable.");
  const save=async (changes:Partial<BillingState>)=>{
    const r=await col.updateOne({_id:id,lock},{$set:changes});
    if(!r.matchedCount) throw new Error("Billing operation expired.");
    Object.assign(state,changes);
  };
  try { return await work(state,save); }
  finally { await col.updateOne({_id:id,lock},{$unset:{lock:"",lockUntil:""}}); }
}
async function getPrice(plan:Plan, interval:Interval) {
  const mode=requireMode(), tax=process.env.STRIPE_TAX_BEHAVIOR || "inclusive";
  const lookup=sku(plan,interval);
  const q=await stripe("prices?"+new URLSearchParams({"lookup_keys[]":lookup,active:"true",limit:"10"}));
  if(q.data?.length===1) {
    const p=q.data[0];
    if(!identifyPrice(p) || p.tax_behavior!==tax) throw new Error("Existing Stripe price does not match expected billing settings.");
    return p;
  }
  if(q.data?.length) throw new Error("Duplicate Stripe catalogue prices.");
  const productId="ot_"+plan+"_v1";
  try { await stripe("products/"+productId); }
  catch(e) {
    if(!(e instanceof StripeError) || e.status!==404) throw e;
    try { await stripe("products",{id:productId,name:"Contract-Pulse — "+plan,"metadata[service]":"opportunity_tracker"},"ot-product-"+mode+"-"+plan); }
    catch(e) { if(!(e instanceof StripeError) || !["resource_already_exists","idempotency_key_in_use"].includes(e.code||"")) throw e; }
  }
  try {
    return await stripe("prices",{product:productId,currency:"gbp",unit_amount:prices[plan][interval],"recurring[interval]":interval,lookup_key:lookup,tax_behavior:tax},"ot-price-"+mode+"-"+lookup+"-"+tax);
  } catch(e) {
    const found=await stripe("prices?"+new URLSearchParams({"lookup_keys[]":lookup,active:"true",limit:"10"}));
    if(found.data?.length===1 && identifyPrice(found.data[0]) && found.data[0].tax_behavior===tax) return found.data[0];
    throw e;
  }
}
async function invoices(customerId:string, mode:"test"|"live", companyId:string) {
  // Stripe is the source of truth. Store invoice snapshots for the local admin.
  const collection=(await db()).collection("billing_invoices");
  const rows:any[]=[]; let after="";
  for(let page=0;page<3;page++) {
    const q=new URLSearchParams({customer:customerId,limit:"100"});
    if(after) q.set("starting_after",after);
    const result=await stripe("invoices?"+q);
    for(const i of result.data||[]) {
      if(!stripeId(i.id,"in") || stripeId(i.customer,"cus")!==customerId || i.livemode!==(mode==="live")) continue;
      const record={companyId,mode,currency:i.currency,status:i.status,amountPaid:i.amount_paid||0,amountDue:i.amount_due||0,
        number:i.number||"",createdAt:new Date(i.created*1000),paidAt:i.status_transitions?.paid_at ? new Date(i.status_transitions.paid_at*1000):null,
        hostedUrl:i.hosted_invoice_url||"",pdf:i.invoice_pdf||""};
      await collection.updateOne({_id:mode+":"+i.id} as any,{$set:record},{upsert:true});
      rows.push(record);
    }
    if(!result.has_more) break;
    after=result.data?.at(-1)?.id||"";
    if(!after) break;
  }
  return rows;
}
async function subscription(state:BillingState,save:(v:Partial<BillingState>)=>Promise<void>) {
  if(!state.customerId) return null;
  const subs=await stripe("subscriptions?"+new URLSearchParams({customer:state.customerId,status:"all",limit:"100","expand[]":"data.latest_invoice"}));
  const current=(subs.data||[]).filter((s:any)=>!["canceled","incomplete_expired"].includes(s.status));
  if(subs.has_more || current.length>1) {
    await save({status:"review_required",paid:false,refreshedAt:new Date()});
    throw new Error("Multiple subscriptions require administrator review.");
  }
  const s=current[0];
  if(!s) {
    await save({status:state.subscriptionId?"canceled":"unpaid",paid:false,refreshedAt:new Date()});
    return null;
  }
  if(stripeId(s.customer,"cus")!==state.customerId || s.livemode!==(state.mode==="live")) throw new Error("Subscription ownership mismatch.");
  const item=s.items?.data?.[0];
  const price=s.items?.data?.length===1 && item.quantity===1 ? identifyPrice(item.price):null;
  const end=item?.current_period_end ?? s.current_period_end;
  const paid=s.latest_invoice?.status==="paid";
  await save({subscriptionId:s.id,status:price?s.status:"review_required",paid:!!(price&&paid),
    ...(price||{}),periodEnd:new Date(Number.isFinite(end)?end*1000:0),cancelAtEnd:!!s.cancel_at_period_end,refreshedAt:new Date()});
  return s;
}
async function ensureCustomer(a:Account,state:BillingState,save:(v:Partial<BillingState>)=>Promise<void>) {
  if(state.customerId) return state.customerId;
  const customer=await stripe("customers",{name:a.company.name,email:a.user._id,"metadata[company_id]":a.company._id,"metadata[service]":"opportunity_tracker"},"ot-customer-"+state.mode+"-"+a.company._id);
  const id=stripeId(customer,"cus");
  if(!id) throw new Error("Invalid Stripe customer.");
  await save({customerId:id});
  return id;
}
const returnPath=()=>appOrigin()+"/dashboard?tab=subscription";
export async function checkout(a:Account, plan:Plan, interval:Interval) {
  return locked(a.company._id,async(state,save)=>{
    const customer=await ensureCustomer(a,state,save);
    if(await subscription(state,save)) throw new Error("An existing subscription must be managed in your billing portal.");
    const price=await getPrice(plan,interval), priceId=price.id;
    const automaticTax=process.env.STRIPE_AUTOMATIC_TAX==="true";
    // Persist the idempotency key before calling Stripe. Recover an interrupted checkout
    // using exactly the same parameters before creating a replacement.
    async function create(key:string, selectedPrice:string) {
      return stripe("checkout/sessions",{mode:"subscription",customer,"client_reference_id":a.company._id,
        "metadata[company_id]":a.company._id,"subscription_data[metadata][company_id]":a.company._id,
        "line_items[0][price]":selectedPrice,"line_items[0][quantity]":1,
        "payment_method_types[0]":"card","billing_address_collection":"required",
        "customer_update[address]":"auto","customer_update[name]":"auto",
        "tax_id_collection[enabled]":true,"automatic_tax[enabled]":automaticTax,
        success_url:appOrigin()+"/api/billing/return",cancel_url:returnPath()+"&checkout=canceled"},key);
    }
    if(state.checkoutKey && state.checkoutPrice) {
      let previous=state.checkoutSession ? await stripe("checkout/sessions/"+state.checkoutSession) : await create(state.checkoutKey,state.checkoutPrice);
      if(stripeId(previous.customer,"cus")!==customer) throw new Error("Checkout ownership mismatch.");
      if(previous.status==="complete") {
        const found=await subscription(state,save);
        if(found) throw new Error("Checkout completed. Refresh membership before trying again.");
        const previousSub=stripeId(previous.subscription,"sub");
        if(!previousSub) throw new Error("Checkout confirmation is still pending.");
        const old=await stripe("subscriptions/"+previousSub);
        if(!["canceled","incomplete_expired"].includes(old.status)) throw new Error("Checkout confirmation is still pending.");
      }
      if(previous.status==="open" && state.checkoutPrice===priceId && (previous.automatic_tax?.enabled===true)===automaticTax) {
        await save({checkoutSession:previous.id});
        return stripeUrl(previous.url,["checkout.stripe.com"]);
      }
      if(previous.status==="open") await stripe("checkout/sessions/"+previous.id+"/expire",{});
    }
    const key="ot-checkout-"+randomUUID();
    await save({checkoutKey:key,checkoutPrice:priceId,checkoutSession:""});
    const session=await create(key,priceId);
    await save({checkoutSession:session.id});
    return stripeUrl(session.url,["checkout.stripe.com"]);
  });
}
async function portalConfiguration() {
  const mode=requireMode();
  const catalog=await Promise.all((["starter","professional"] as const).map(async plan=>({plan,month:await getPrice(plan,"month"),year:await getPrice(plan,"year")})));
  const params:Record<string,string|boolean>={"business_profile[headline]":"Manage your Contract-Pulse membership",
    "features[invoice_history][enabled]":true,"features[payment_method_update][enabled]":true,
    "features[customer_update][enabled]":true,"features[customer_update][allowed_updates][0]":"address",
    "features[customer_update][allowed_updates][1]":"tax_id","features[subscription_cancel][enabled]":true,
    "features[subscription_cancel][mode]":"at_period_end","features[subscription_update][enabled]":true,
    "features[subscription_update][default_allowed_updates][0]":"price","features[subscription_update][proration_behavior]":"always_invoice",
    "metadata[service]":"opportunity_tracker","metadata[version]":"v1"};
  catalog.forEach((p,i)=>{
    params["features[subscription_update][products]["+i+"][product]"]=p.month.product;
    params["features[subscription_update][products]["+i+"][prices][0]"]=p.month.id;
    params["features[subscription_update][products]["+i+"][prices][1]"]=p.year.id;
  });
  const key="ot-portal-"+mode+"-"+catalog.flatMap(p=>[p.month.id,p.year.id]).join("-");
  // Persist config ID to avoid creating a new configuration after idempotency expiry.
  const cfg=(await db()).collection("billing_config");
  const existing=await cfg.findOne({_id:key} as any);
  if(existing?.configurationId) return existing.configurationId;
  const created=await stripe("billing_portal/configurations",params,key);
  await cfg.updateOne({_id:key} as any,{$set:{configurationId:created.id}},{upsert:true});
  return created.id;
}
export async function portal(a:Account, cancel=false) {
  return locked(a.company._id,async(state)=>{
    if(isManualTestAccess(state)) throw new Error("Temporary access has no Stripe subscription.");
    if(!state.customerId) throw new Error("Start a subscription first.");
    const subscriptionId=stripeId(state.subscriptionId,"sub");
    if(cancel && (!subscriptionId || !hasCurrentSubscription(state) || state.cancelAtEnd || state.status==="review_required"))
      throw new Error("No renewable subscription to cancel.");
    const configuration=await portalConfiguration();
    const returnUrl=appOrigin()+"/api/billing/return";
    const session=await stripe("billing_portal/sessions",{customer:state.customerId,configuration,return_url:returnUrl,
      ...(cancel?{"flow_data[type]":"subscription_cancel","flow_data[subscription_cancel][subscription]":subscriptionId!,
        "flow_data[after_completion][type]":"redirect","flow_data[after_completion][redirect][return_url]":returnUrl}:{})});
    return stripeUrl(session.url,["billing.stripe.com"]);
  });
}
export async function refreshBilling(companyId:string) {
  return locked(companyId,async(state,save)=>{
    if(!state.customerId) return;
    const s=await subscription(state,save);
    // Clear a completed attempt when a subscription is visible, including canceled history.
    if(state.checkoutSession) {
      const checkout=await stripe("checkout/sessions/"+state.checkoutSession);
      if((checkout.status==="complete" && s) || checkout.status==="expired") await save({checkoutSession:"",checkoutKey:"",checkoutPrice:""});
    }
    await invoices(state.customerId,state.mode,companyId);
    return s;
  });
}
export async function processWebhook(event:any) {
  const mode=requireMode();
  if(event.livemode!==(mode==="live") || !stripeId(event.id,"evt")) throw new Error("Event environment mismatch.");
  if(!["checkout.session.completed","checkout.session.expired","checkout.session.async_payment_succeeded","checkout.session.async_payment_failed","customer.subscription.created","customer.subscription.updated","customer.subscription.deleted","invoice.paid","invoice.payment_failed","invoice.payment_action_required","invoice.voided","invoice.marked_uncollectible","charge.refunded"].includes(event.type)) return;
  const customer=stripeId(event.data?.object?.customer,"cus");
  if(!customer) return;
  const state=await (await states()).findOne({customerId:customer,mode});
  if(!state) return;
  const companyId=state._id.slice(mode.length+1);
  // Re-read authoritative Stripe state under the company lock. Replayed/out-of-order
  // events cannot roll a company backwards to the event's old snapshot.
  await refreshBilling(companyId);
}
export async function invoiceHistory(a:Account) {
  if(a.role!=="admin") return [];
  const mode=billingMode();
  if(mode!=="test" && mode!=="live") return [];
  return (await (await db()).collection("billing_invoices").find({mode,companyId:a.company._id},{projection:{_id:0}}).sort({createdAt:-1}).limit(100).toArray()).map(r=>({
    number:String(r.number||"Invoice"),status:String(r.status),amountPaid:Number(r.amountPaid),amountDue:Number(r.amountDue),
    date:new Date(r.createdAt), hostedUrl:safeInvoice(r.hostedUrl),pdf:safeInvoice(r.pdf)
  }));
}
function safeInvoice(url:unknown) {
  try{return stripeUrl(url,["invoice.stripe.com","pay.stripe.com","billing.stripe.com","files.stripe.com"]);}catch{return "";}
}
