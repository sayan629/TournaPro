import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import mongoose from 'mongoose'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { readConfig, readAuthConfig } from '../src/config.js'
import { startServer } from '../src/startup.js'
import { createCloudinaryMedia } from '../src/competition/cloudinary-media.js'

if (process.env.TOURNAPRO_LIVE_VERIFY !== 'isolated-collections') throw new Error('Explicit isolated-collections verification required.')
const prefix = 'tp_verify_' + randomUUID().replaceAll('-', '') + '_'
const config = { ...readConfig(), auth: readAuthConfig(), port: 0, host: '127.0.0.1', origin: 'http://127.0.0.1:5188' }
const password = randomBytes(24).toString('base64url')
const storage = createCloudinaryMedia(config.cloudinary)
let database, server, vite, browser
let stage = 'startup'
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFUlEQVR4nGOUj9vyn4GBgYEJRIAwACCjAjQeRD+sAAAAAElFTkSuQmCC','base64')
try {
  server = await startServer(config, { connect: async uri => {
    database = mongoose.createConnection(uri,{serverSelectionTimeoutMS:8000,bufferCommands:false})
    await database.asPromise()
    const original=database.model.bind(database)
    database.model=(name,schema,collection,options)=>original(name,schema,schema?prefix+name.toLowerCase():collection,options)
    return database
  },log:()=>{} })
  const backend='http://127.0.0.1:'+server.server.address().port
  process.env.VITE_API_BASE_URL='/api/v1'
  process.env.VITE_DEMO_MODE='false'
  vite=await createServer({server:{host:'127.0.0.1',port:5188,strictPort:true,proxy:{'/api':backend,'/socket.io':{target:backend,ws:true}}}})
  await vite.listen()
  browser=await chromium.launch({channel:'msedge',headless:true})
  const player=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'})
  const manager=await browser.newPage({viewport:{width:1440,height:1000}})
  const organizer=await browser.newPage({viewport:{width:1440,height:1000}})
  const spectator=await browser.newPage({viewport:{width:1440,height:1000}})
  const admin=await browser.newPage({viewport:{width:1440,height:1000}})
  const pages=[player,manager,organizer,spectator,admin]
  for(const page of pages)page.setDefaultTimeout(20000)
  const url=config.origin
  async function api(path,method='GET',token,body){
    const response=await fetch(backend+'/api/v1'+path,{method,headers:{...(token&&{Authorization:'Bearer '+token}),...(body!==undefined&&{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)})
    const json=response.status===204?null:await response.json()
    assert.ok(response.ok,path+' '+response.status+' '+(json?.error?.code||''))
    return json?.data
  }
  async function seed(name,role){
    const email=name.toLowerCase().replaceAll(' ','-')+'@example.test'
    const created=await api('/auth/register','POST',undefined,{fullName:name,email,password})
    if(role!=='player')await database.models.User.updateOne({_id:created.user.id},{$set:{role}})
    const logged=await api('/auth/login','POST',undefined,{email,password})
    return {id:created.user.id,email,token:logged.accessToken}
  }
  async function login(page,email){
    await page.goto(url+'/login')
    await page.getByLabel('Email address').fill(email)
    await page.getByLabel('Password',{exact:true}).fill(password)
    await page.getByRole('button',{name:'Sign in',exact:true}).click()
    await page.getByRole('heading',{name:/Welcome,/}).waitFor()
  }
  stage='player registration and session'
  await player.goto(url+'/register')
  await player.getByLabel('Full name').fill('Browser Player')
  await player.getByLabel('Email address').fill('browser-player@example.test')
  await player.getByLabel('Password',{exact:true}).fill(password)
  await player.getByLabel('Confirm password').fill(password)
  await player.getByRole('button',{name:'Create account'}).click()
  await player.getByRole('heading',{name:'Welcome, Browser Player'}).waitFor()
  await player.reload()
  await player.getByRole('heading',{name:'Welcome, Browser Player'}).waitFor()
  const playerId=String((await database.models.User.findOne({email:'browser-player@example.test'}))._id)
  await player.goto(url+'/profile/edit')
  await player.getByLabel('Full name').fill('Browser Player Updated')
  await player.getByLabel('Location').fill('Pune')
  await player.getByLabel('Choose PNG (1 MiB maximum)').setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:image})
  await player.getByRole('button',{name:'Save profile'}).click()
  await player.getByText('Profile saved.',{exact:true}).waitFor()
  assert.equal((await database.models.User.findById(playerId)).location,'Pune')
  assert.ok((await database.models.User.findById(playerId)).avatarMedia.publicId)
  await player.goto(url+'/admin')
  await player.getByRole('heading',{name:'Welcome, Browser Player Updated'}).waitFor()
  console.log('Player: registration, login, restoration, profile/avatar, and admin guard passed.')

  stage='manager team and invitation'
  const managerAccount=await seed('Browser Manager','team_manager')
  const owner=await seed('Browser Organizer','organizer')
  const adminAccount=await seed('Browser Admin','admin')
  const opponent=await seed('Browser Opponent','player')
  await login(manager,managerAccount.email)
  await manager.goto(url+'/teams/new')
  await manager.getByLabel('Team name').fill('Browser Cricket Club')
  await manager.getByLabel('Home city').fill('Pune')
  await manager.getByRole('button',{name:'Save team'}).click()
  await manager.getByRole('heading',{name:'Browser Cricket Club'}).waitFor()
  const team=await database.models.Team.findOne({name:'Browser Cricket Club'})
  assert.ok(team, "Team persisted")
  await manager.getByLabel('Player account ID').fill(playerId)
  await manager.getByRole('button',{name:'Submit',exact:true}).click()
  await manager.getByText('Changes saved.',{exact:true}).waitFor()
  await player.goto(url+'/teams')
  await player.getByRole('button',{name:'Accept',exact:true}).click()
  await player.getByText('Changes saved.',{exact:true}).waitFor()
  await player.getByRole('link',{name:'Browser Cricket Club'}).waitFor()
  assert.ok(await database.models.TeamMembership.exists({team:team._id,user:playerId}), 'Invitation acceptance persisted')
  console.log('Manager: team creation and real invitation acceptance passed.')

  stage='organizer wizard'
  await login(organizer,owner.email)
  await organizer.goto(url+'/organizer/tournaments/new')
  await organizer.getByLabel('Tournament name').fill('Browser Badminton Cup')
  await organizer.locator('select').first().selectOption('Badminton')
  await organizer.getByLabel('Tournament description').fill('Isolated browser verification tournament')
  await organizer.getByRole('button',{name:'Continue'}).click()
  await organizer.getByRole('button',{name:'Continue'}).click()
  await organizer.getByRole('button',{name:'Continue'}).click()
  await organizer.getByLabel('City or online region').fill('Pune')
  await organizer.getByLabel('Venue or online platform').fill('Test court')
  await organizer.getByRole('button',{name:'Continue'}).click()
  await organizer.getByRole('button',{name:'Publish tournament'}).click()
  await organizer.getByRole('heading',{name:'Browser Badminton Cup'}).waitFor()
  const wizardEvent=await database.models.Tournament.findOne({name:'Browser Badminton Cup'})
  assert.equal(wizardEvent.status,'upcoming')
  console.log('Organizer: real five-step wizard and publish passed.')

  stage='registration, approval and fixtures'
  const now=Date.now(),date=offset=>new Date(now+offset).toISOString()
  const entry=await api('/tournaments','POST',owner.token,{name:'Browser Registration Cup',slug:'browser-registration-cup',sport:'Badminton',entryType:'individual',format:'round_robin',visibility:'public',capacity:4,opens:date(-3600000),closes:date(3600000),start:date(7200000),end:date(86400000),location:'Pune',venue:'Test court',timezone:'UTC',description:'Isolated browser registration',config:{bestOf:3,points:21}})
  await api('/tournaments/'+entry._id+'/publish','POST',owner.token,{})
  await player.goto(url+'/tournaments/'+entry.slug+'/register')
  await player.getByRole('button',{name:'Submit registration'}).click()
  await player.getByRole('heading',{name:'My registrations'}).waitFor()
  await organizer.goto(url+'/organizer/tournaments/'+entry.slug+'/registrations')
  await organizer.getByRole('button',{name:'Approved',exact:true}).click()
  await organizer.getByText('approved',{exact:true}).waitFor()
  const other=await api('/tournaments/'+entry._id+'/registrations','POST',opponent.token,{})
  await api('/registrations/'+other._id+'/decision','PATCH',owner.token,{status:'approved'})
  await api('/tournaments/'+entry._id+'/status','PATCH',owner.token,{status:'registration_closed'})
  await organizer.goto(url+'/organizer/tournaments/'+entry.slug)
  await organizer.getByRole('button',{name:'Generate fixtures'}).click()
  await organizer.getByRole('link',{name:/Browser Player Updated vs Browser Opponent|Browser Opponent vs Browser Player Updated/}).waitFor()
  console.log('Player/organizer: registration submission, approval and fixture generation passed.')

  stage='six scoreboards'
  const sports=[
    ['Cricket',{overs:1,playingXI:2},{innings:[{side:0,runs:6,wickets:0,overs:'1.0'},{side:1,runs:7,wickets:0,overs:'0.5'}]}],
    ['Football',{duration:90,extraTime:false,penalties:false},{goals:[2,1]}],
    ['Badminton',{bestOf:3,points:21},{games:[[21,10],[21,14]]}],
    ['Basketball',{periods:4,periodLength:10,overtime:5},{quarters:[[20,10],[20,10],[20,10],[20,10]],overtime:[]}],
    ['Volleyball',{bestOf:3,setPoints:25,decidingPoints:15},{sets:[[25,10],[25,12]]}],
    ['Esports',{title:'Test game',platform:'PC',region:'Asia',bestOf:1},{maps:[{name:'Arena',rounds:[13,5],finished:true}]}],
  ]
  const matchIds=[]
  for(const [sport,settings,score] of sports){
    const name='Browser '+sport+' Match'
    // Seed approved participants in the isolated namespace to exercise score entry independently.
    const tournament=await database.models.Tournament.create({name,slug:'browser-'+sport.toLowerCase(),sport,format:'round_robin',entryType:'individual',visibility:'public',status:'registration_closed',capacity:2,opens:date(-86400000),closes:date(-3600000),start:date(-1000),end:date(86400000),location:'Pune',venue:'Test venue',timezone:'UTC',description:'Isolated browser match',config:settings,owner:owner.id})
    const entries=await database.models.TournamentRegistration.create([playerId,opponent.id].map(id=>({tournament:tournament._id,entryType:'individual',applicant:id,participantUsers:[id],status:'approved'})))
    await api('/tournaments/'+tournament._id+'/fixtures/generate','POST',owner.token,{})
    const match=(await api('/tournaments/'+tournament._id+'/fixtures')).items[0]
    matchIds.push(match._id)
    await organizer.goto(url+'/matches/'+match._id)
    await organizer.getByRole('button',{name:'start',exact:true}).click()
    await organizer.getByRole('heading',{name:'Enter '+sport+' score'}).waitFor()
    if(sport==='Cricket'){for(const item of score.innings)for(const key of ['runs','wickets','overs'])await organizer.locator('#score-'+key+item.side).fill(String(item[key]))}
    else if(sport==='Football'){await organizer.locator('#score-goals0').fill('2');await organizer.locator('#score-goals1').fill('1')}
    else if(sport==='Esports'){await organizer.locator('#score-map1').fill('Arena');await organizer.locator('#score-m10').fill('13');await organizer.locator('#score-m11').fill('5');await organizer.getByLabel('Map finished').check()}
    else {const key={Badminton:'games',Basketball:'quarters',Volleyball:'sets'}[sport],prefix={Badminton:'g',Basketball:'p',Volleyball:'s'}[sport];for(const [index,pair] of score[key].entries())for(const [side,value] of pair.entries())await organizer.locator('#score-'+prefix+(index+1)+side).fill(String(value))}
    if(sport==='Football'){
      await player.goto(url+'/matches/'+match._id)
      await player.getByText('Live connection active',{exact:true}).waitFor()
    }
    await organizer.getByRole('button',{name:'Confirm result'}).click()
    await organizer.getByText(/Winner:/).waitFor()
    assert.equal((await api('/matches/'+match._id)).status,'completed')
    if(sport==='Football')await player.getByText(/Winner:/).waitFor({timeout:15000})
    await spectator.goto(url+'/matches/'+match._id)
    await spectator.getByText(/Winner:/).waitFor()
    assert.equal(await spectator.getByRole('button',{name:'Confirm result'}).count(),0)
    console.log(sport+' score entry, persisted result and public scoreboard passed.')
  }

  stage='administration and responsive review'
  await login(admin,adminAccount.email)
  await admin.goto(url+'/admin')
  await admin.getByRole('heading',{name:'Platform administration'}).waitFor()
  await admin.goto(url+'/admin/users')
  await admin.getByRole('heading',{name:'Users management'}).waitFor()
  await admin.getByText('Browser Manager',{exact:true}).waitFor()
  await mkdir('review/phase-10',{recursive:true})
  for(const width of [1440,768,390]){
    for(const [page,route,label] of [[spectator,'/','landing'],[spectator,'/tournaments','discovery'],[spectator,'/matches/'+matchIds[0],'cricket'],[player,'/profile','profile'],[manager,'/teams','teams'],[organizer,'/organizer','organizer'],[admin,'/admin','admin']]){
      await page.setViewportSize({width,height:1000})
      await page.goto(url+route)
      await page.locator('h1').first().waitFor()
      await page.waitForTimeout(700)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' overflow at '+width)
      await page.screenshot({path:'review/phase-10/'+label+'-'+width+'.png',fullPage:true})
    }
  }
  console.log('Responsive checks: seven screens at 1440, 768, 390. Reduced-motion player context used.')
  await player.setViewportSize({width:1440,height:1000})
  await player.goto(url+'/profile')
  await player.getByRole('button',{name:'Sign out'}).click()
  await player.getByRole('heading',{name:'Sign in to TournaPro'}).waitFor()
  console.log('Logout and protected navigation passed.')
} catch(error){
  console.error(stage+' failed: '+error.name+' '+(error.name==='AssertionError'||error.name==='TimeoutError'?error.message.split('\n')[0]:''))
  process.exitCode=1
} finally{
  await browser?.close().catch(()=>{})
  await vite?.close().catch(()=>{})
  if(database){
    for(const [model,field] of [['User','avatarMedia'],['Team','logoMedia'],['Tournament','bannerMedia']]){
      for(const item of await database.models[model].find({[field]:{$exists:true}}).lean())if(item[field]?.publicId)await storage.remove(item[field]).catch(()=>{process.exitCode=1})
    }
    for(const model of Object.values(database.models))if(model.collection.name.startsWith(prefix))await model.collection.drop().catch(()=>{})
  }
  if(server)await server.close()
  else await database?.destroy().catch(()=>{})
}


