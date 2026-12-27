import {Body,Controller,Post,Req,UseGuards} from '@nestjs/common'
import {Throttle} from '@nestjs/throttler'
import {z} from 'zod'
import {db,Guard,allow,locale} from './core'
import {googleReport} from './searchConsole'

const event=z.object({
 id:z.string().uuid(), term:z.string().trim().min(1).max(100),
 lang:locale, matches:z.number().int().min(0).max(1000000),
 scope:z.string().max(300).regex(/^\/[^?#]*$/)
})
const date=z.string().regex(/^\d{4}-\d\d-\d\d$/).refine(s=>Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s))
const report=z.object({start:date,end:date,google:z.boolean().default(false)}).refine(x=>x.start<=x.end&&Date.parse(x.end)-Date.parse(x.start)<=365*86400000)

@Controller()
export class SearchStats {
 @Post('public/searches')
 @Throttle({default:{limit:180,ttl:60000}})
 async record(@Body() body:unknown,@Req() req:any){
  if(/bot|crawler|spider|headless|preview|slurp/i.test(req.headers['user-agent']||''))return {accepted:false}
  const {id,lang,term,matches,scope}=event.parse(body)
  const word=term.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')
  if(!word||/@|https?:|\d{9,}|[\x00-\x1f]/.test(word))return {accepted:false}
  await db.$executeRaw`INSERT INTO "SiteSearch" (id,term,lang,matches,scope) VALUES (${id},${word},${lang},${matches},${scope}) ON CONFLICT(id) DO NOTHING`
  return {accepted:true}
 }
 @Post('admin/search-report')
 @UseGuards(Guard)
 async list(@Req() req:any,@Body() body:unknown){
  allow(req)
  const {start,end,google}=report.parse(body)
  if(google)return googleReport(start,end)
  const from=new Date(start+'T00:00:00+08:00'),until=new Date(Date.parse(end+'T00:00:00+08:00')+86400000)
  const rows=await db.$queryRaw`
   WITH events AS (
    SELECT s.id,s.term,s.lang,s.created,s.matches,s.scope,count(i.id) AS leads
    FROM "SiteSearch" s LEFT JOIN "Inquiry" i ON i.payload->>'searchId'=s.id
    AND i.created BETWEEN s.created - interval '5 seconds' AND s.created + interval '30 minutes'
    WHERE s.created>=${from} AND s.created<${until} GROUP BY s.id
   )
   SELECT term,lang,count(*)::int AS searches,sum(leads)::int AS inquiries,
    count(*) FILTER (WHERE matches=0)::int AS zeros,max(created) AS latest,
    (array_agg(matches ORDER BY created DESC))[1] AS matches,
    (array_agg(scope ORDER BY created DESC))[1] AS scope
   FROM events GROUP BY term,lang ORDER BY searches DESC,latest DESC`
  return {rows}
 }
}
