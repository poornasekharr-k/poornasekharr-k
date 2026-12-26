import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const query = `query($login:String!,$cursor:String) {
  user(login:$login) {
    contributionsCollection { contributionCalendar {
      totalContributions weeks { contributionDays { date contributionCount } }
    }}
    repositories(first:100,after:$cursor,privacy:PUBLIC,ownerAffiliations:OWNER,isFork:false) {
      totalCount pageInfo { hasNextPage endCursor }
      nodes { languages(first:100) { edges { size node { name } } } }
    }
  }
}`;
let cursor, calendar, count;
const sizes = new Map();
do {
  const args = ['api','graphql','-f','query='+query,'-f','login=poornasekharr-k'];
  if (cursor) args.push('-f','cursor='+cursor);
  const {data:{user}} = JSON.parse(execFileSync(process.env.GH_BIN || 'gh', args));
  calendar = user.contributionsCollection.contributionCalendar;
  const repos = user.repositories;
  count = repos.totalCount;
  for (const repo of repos.nodes) {
    for (const {node,size} of repo.languages.edges)
      sizes.set(node.name,(sizes.get(node.name)||0)+size);
  }
  cursor = repos.pageInfo.hasNextPage && repos.pageInfo.endCursor;
} while (cursor);

const days = calendar.weeks.flatMap(w=>w.contributionDays);
if (!days.length || !sizes.size) throw Error('Incomplete GitHub data');
const today = new Date().toISOString().slice(0,10);
let current=0, best=0;
for (const day of days) {
  if (day.date>today || (day.date===today && !day.contributionCount)) continue;
  current = day.contributionCount ? current+1 : 0;
  best = Math.max(best,current);
}
const languages = [...sizes].sort((a,b)=>b[1]-a[1]).slice(0,3);
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;');
const cards = [
  ['GitHub stats','#569EFF',calendar.totalContributions,'contributions · 12 months',count+' public repos · excl. forks'],
  ['Top languages','#B897FF',languages[0][0],'by code volume',languages.slice(1).map(([name])=>name).join('  /  ')],
  ['Daily streak','#46DFEC',current,'consecutive days','Best in 12 mo · '+best+' days']
];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="920" height="180" viewBox="0 0 920 180">
<title>GitHub activity for the past 12 months through ${today}</title>
<g font-family="system-ui, sans-serif">
${cards.map(([title,color,value,label,detail],i)=>`<g transform="translate(${312*i} 2)">
<rect width="296" height="176" rx="16" fill="#091630" fill-opacity=".96" stroke="${color}"/>
<text x="20" y="36" font-size="21" font-weight="600" fill="${color}">${title}</text>
<text x="20" y="85" font-size="${Math.min(37,Math.floor(380/String(value).length))}" font-weight="700" fill="#F4F8FF">${escape(value)}</text>
<text x="20" y="114" font-size="18" fill="#BCD1F0">${label}</text>
<text x="20" y="151" font-size="17" fill="${color}">${escape(detail)}</text>
</g>`).join('\n')}
</g></svg>`;
mkdirSync('dist',{recursive:true});
writeFileSync('dist/activity.svg',svg);
