import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {billingMode,entitled,prices,sku,identifyPrice,type BillingState} from "../lib/billing-model";
import {validSignature,stripeUrl} from "../lib/stripe";
import {canAccess} from "../lib/membership";
test("the catalogue uses exactly the four specified GBP prices",()=>{
  assert.deepEqual(prices,{starter:{month:3999,year:37999},professional:{month:6999,year:74999}});
  for(const plan of ["starter","professional"] as const) for(const interval of ["month","year"] as const){
    const p={lookup_key:sku(plan,interval),currency:"gbp",unit_amount:prices[plan][interval],recurring:{interval,interval_count:1}};
    assert.deepEqual(identifyPrice(p),{plan,interval,amount:p.unit_amount});
    assert.equal(identifyPrice({...p,unit_amount:1}),null);
    assert.equal(identifyPrice({...p,currency:"usd"}),null);
  }
});
test("billing is environment-isolated and live requires explicit approval",()=>{
  assert.equal(billingMode({}),"preview");
  assert.equal(billingMode({APP_URL:"https://app.example.invalid"}),"unconfigured");
  assert.equal(billingMode({STRIPE_API_KEY:"sk_test_example"}),"test");
  assert.equal(billingMode({STRIPE_API_KEY:"sk_live_example"}),"unconfigured");
  assert.equal(billingMode({STRIPE_API_KEY:"sk_live_example",STRIPE_BILLING_MODE:"live",STRIPE_LIVE_APPROVED:"yes",STRIPE_WEBHOOK_SECRET:"whsec_test",STRIPE_TAX_BEHAVIOR:"inclusive",STRIPE_AUTOMATIC_TAX:"false"}),"live");
  const live={STRIPE_API_KEY:"sk_live_example",STRIPE_BILLING_MODE:"live",STRIPE_LIVE_APPROVED:"yes",STRIPE_WEBHOOK_SECRET:"whsec_test",STRIPE_TAX_BEHAVIOR:"inclusive"};
  assert.equal(billingMode({...live,STRIPE_AUTOMATIC_TAX:"true"}),"unconfigured");
  assert.equal(billingMode({...live,STRIPE_AUTOMATIC_TAX:"false"}),"live");
  assert.equal(billingMode(live),"unconfigured");
  const now=Date.now();const active:BillingState={_id:"test:a",mode:"test",status:"active",paid:true,plan:"professional",interval:"month",periodEnd:new Date(now+10000)};
  assert.equal(entitled(active,"test",now),true);
  for(const status of ["past_due","unpaid","canceled","incomplete","trialing"]) assert.equal(entitled({...active,status},"test",now),false);
  assert.equal(entitled({...active,paid:false},"test",now),false);
  assert.equal(entitled(active,"live",now),false);
  assert.equal(entitled(active,"test",now+10001),false);
  assert.equal(canAccess({plan:"professional",entitled:false},{kind:"wide",regionIds:["lon"]}),false);
});
test("webhook verification checks timestamp, raw body and signature",()=>{
  const body='{"id":"evt_mock"}',secret="whsec_mock",now=Date.now(),t=Math.floor(now/1000);
  const signature=createHmac("sha256",secret).update(t+"."+body).digest("hex");
  const header="t="+t+",v1="+signature;
  assert.equal(validSignature(body,header,secret,now),true);
  assert.equal(validSignature(body+" ",header,secret,now),false);
  assert.equal(validSignature(body,header,secret,now+301000),false);
  assert.equal(validSignature(body,header,"wrong",now),false);
  assert.throws(()=>stripeUrl("https://checkout.stripe.com.evil.test",["checkout.stripe.com"]));
});

test("pending checkout is separate from current Stripe subscriptions",async()=>{
  const {hasCurrentSubscription}=await import("../lib/billing-model");
  assert.equal(hasCurrentSubscription(null),false);
  const pending:BillingState={_id:"test:c",mode:"test",status:"unpaid",checkoutSession:"cs_test_example"};
  assert.equal(hasCurrentSubscription(pending),false);
  assert.equal(hasCurrentSubscription({...pending,status:"review_required"}),true);
  for(const status of ["active","past_due","unpaid","incomplete"]) assert.equal(hasCurrentSubscription({...pending,subscriptionId:"sub_example",status}),true);
  for(const status of ["canceled","incomplete_expired"]) assert.equal(hasCurrentSubscription({...pending,subscriptionId:"sub_example",status}),false);
});
