// Test-only Stripe simulator. All requests to Stripe stay in this process.
const fs=require("node:fs");
const original=global.fetch;
const load=()=>JSON.parse(fs.readFileSync(process.env.MOCK_STRIPE_STATE,"utf8"));
const save=s=>fs.writeFileSync(process.env.MOCK_STRIPE_STATE,JSON.stringify(s));
global.fetch=async(input,init={})=>{
  if(!String(input).startsWith("https://api.stripe.com/v1/"))return original(input,init);
  if(init.headers.Authorization!=="Bearer sk_test_mock")return new Response("{}",{status:401});
  const url=new URL(input),path=url.pathname.slice(4),post=init.method==="POST",p=new URLSearchParams(init.body||"");
  const s=load(),done=o=>{save(s);return Response.json(o)},err=(code,status=404)=>Response.json({error:{code}},{status});
  s.calls.push({path,post,params:Object.fromEntries(p),key:init.headers["Idempotency-Key"]});
  if(path==="customers"&&post)return done({id:"cus_mock",livemode:false});
  if(path.startsWith("products/"))return s.products[path.split("/")[1]]?done(s.products[path.split("/")[1]]):err("resource_missing");
  if(path==="products"&&post){const o={id:p.get("id"),livemode:false};s.products[o.id]=o;return done(o);}
  if(path==="prices"&&!post)return done({data:Object.values(s.prices).filter(v=>v.lookup_key===url.searchParams.get("lookup_keys[]"))});
  if(path==="prices"&&post){
    const obj={id:"price_"+p.get("lookup_key"),lookup_key:p.get("lookup_key"),product:p.get("product"),currency:p.get("currency"),unit_amount:+p.get("unit_amount"),recurring:{interval:p.get("recurring[interval]"),interval_count:1},tax_behavior:p.get("tax_behavior"),livemode:false};
    s.prices[obj.id]=obj;return done(obj);
  }
  if(path==="subscriptions"&&!post)return done({data:s.subscription?[s.subscription]:[],has_more:false});
  if(path.startsWith("subscriptions/")&&!post)return s.subscription?done(s.subscription):err("resource_missing");
  if(path==="checkout/sessions"&&post){
    const key=init.headers["Idempotency-Key"];
    const old=Object.values(s.sessions).find(v=>v.key===key);
    if(old)return done(old);
    const id="cs_test_"+String(Object.keys(s.sessions).length+1);
    const obj={id,key,status:"open",customer:p.get("customer"),price:p.get("line_items[0][price]"),automatic_tax:{enabled:p.get("automatic_tax[enabled]")==="true"},url:"https://checkout.stripe.com/c/pay/"+id,livemode:false};
    s.sessions[id]=obj;return done(obj);
  }
  if(path.startsWith("checkout/sessions/")){
    const obj=s.sessions[path.split("/")[2]];
    if(!obj)return err("resource_missing");
    if(post&&path.endsWith("/expire"))obj.status="expired";
    return done(obj);
  }
  if(path==="invoices"&&!post)return done({data:s.invoices,has_more:false});
  if(path==="billing_portal/configurations"&&post)return done({id:"bpc_mock",livemode:false});
  if(path==="billing_portal/sessions"&&post)return done({id:"bps_mock",url:"https://billing.stripe.com/p/session/test_mock",livemode:false});
  return err("unknown_mock_path",400);
};
