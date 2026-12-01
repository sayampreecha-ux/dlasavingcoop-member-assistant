import {installReviewedFixtureClock,REVIEWED_FIXTURE_TIME} from './reviewed-fixture-clock.mjs';
if(process.env.MEMBER_MONITOR_FILE||process.env.QA_HTML||process.env.MEMBER_APP_URL)throw Error('Historical clock forbidden with external evidence');
installReviewedFixtureClock();
console.log('HISTORICAL_FIXTURE_CLOCK',REVIEWED_FIXTURE_TIME);
