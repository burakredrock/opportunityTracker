import { subscriptionRegions } from "@/lib/location-store";
export async function RegionSelect({selected,disabled=false}:{selected?:string|null;disabled?:boolean}) {
  const options=await subscriptionRegions().catch(()=>[]);
  return <>
    <select name="subscriptionRegionId" defaultValue={selected||""} required disabled={disabled||!options.length}>
      <option value="">Choose your region</option>
      {options.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
    </select>
    {!options.length&&<span className="tiny muted">Region list unavailable. Please retry.</span>}
  </>;
}
