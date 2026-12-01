// Historical behavior fixtures only. Never import from application or live-source checks.
export const REVIEWED_FIXTURE_TIME='2026-10-26T12:00:00Z';
export function installReviewedFixtureClock(){
 const RealDate=globalThis.Date;
 globalThis.Date=class extends RealDate {constructor(...args){super(...(args.length?args:[REVIEWED_FIXTURE_TIME]));}static now(){return new RealDate(REVIEWED_FIXTURE_TIME).getTime();}};
 return ()=>{globalThis.Date=RealDate;};
}
