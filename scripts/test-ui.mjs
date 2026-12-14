import {chromium, webkit} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=process.env.UI_WEBKIT ? await webkit.launch({headless:true}) : await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000},hasTouch:!!process.env.UI_WEBKIT});
const errors=[];page.on('pageerror', e=>errors.push(e.message));
const session={access_token:'mock',refresh_token:'mock-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'11111111-1111-4111-8111-111111111111',email:'preview@example.com'}};
let profile={display_name:'',avatar_path:null,avatar_url:null}; let trades=[]; let strategies=[]; const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5WQAAAAASUVORK5CYII=';
let month='';
await page.route('**/api/**',async route=>{
 const req=route.request(),url=new URL(req.url()),path=url.pathname;
 let data;
 if(path==='/api/auth/login') data={data:{session}};
 else if(path==='/api/leaderboard')data={data:[
   {name:'Pat',avatar_url:'/images/t-logo-silver-transparent.png',net:'70000',me:true,trades:32},
   {name:'Korn',net:'50000',me:false,trades:24},
   {name:'Mew',net:'-16000',me:false,trades:18},
   {name:'Ann',net:'-18000',me:false,trades:0}
 ]};
 else if(path==='/api/profile'){if(req.method()==='PUT')profile.display_name=req.postDataJSON().display_name;data={data:profile};}
 else if(path==='/api/profile/avatar'){profile.avatar_path=req.method()==='DELETE'?null:'owner/avatar.png';profile.avatar_url=profile.avatar_path?image:null;data={data:profile};}
 else if(path.startsWith('/api/strategies/')&&req.method()==='DELETE'){strategies=[];await route.fulfill({status:204});return;}
 else if(path==='/api/strategies'){ if(req.method()==='POST'){const name=req.postDataJSON().name;const item={id:'strategy-1',name};strategies.push(item);data={data:item};}else data={data:strategies};}
 else if(path.endsWith('/image')){if(req.method()==='POST'){trades[0].image_path='test/image.png';data={data:{image_path:'test/image.png'}};}else data={data:{url:image}};}
 else if(path==='/api/reports'){
 month=url.searchParams.get('from').slice(0,7);
 const count=Number(url.searchParams.get('to').slice(-2));
 const net=trades.reduce((s,t)=>s+t.net_pnl_cents,0);
 data={data:{from:month+'-01',to:month+'-'+count,currency:'USD',timezone:'Asia/Bangkok',summary:{total_trades:trades.length,wins:trades.length,losses:0,breakeven:0,net_pnl_cents:String(net),fees_cents:'100',win_rate:trades.length?100:0,profit_factor:null},daily:Array.from({length:count},(_,i)=>({date:month+'-'+String(i+1).padStart(2,'0'),trade_count:i===2?trades.length:0,net_pnl_cents:i===2?String(net):'0',cumulative_pnl_cents:i>=2?String(net):'0'}))}};
 }else if(path==='/api/trades'&&req.method()==='POST') {const t=req.postDataJSON();trades.push({...t,id:'33333333-3333-4333-8333-333333333333',user_id:session.user.id,net_pnl_cents:t.gross_pnl_cents-t.fees_cents});data={data:trades.at(-1)};}
 else if(path.startsWith('/api/trades/')&&req.method()==='PUT'){const t=req.postDataJSON();trades[0]={...trades[0],...t,net_pnl_cents:t.gross_pnl_cents-t.fees_cents};data={data:trades[0]};}
 else if(path.startsWith('/api/trades/')&&req.method()==='DELETE'){trades=[];await route.fulfill({status:204});return;}
 else if(path==='/api/trades')data={data:trades,pagination:{total:trades.length,page:1,limit:10}};
 else data={data:{signed_out:true}};
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
});
try{
 await page.goto('http://127.0.0.1:3107');
 await page.locator(".login-brand").waitFor();
 await page.evaluate(()=>document.fonts.ready);
 const fontRoles=await page.evaluate(()=>({body:getComputedStyle(document.body).fontFamily,heading:getComputedStyle(document.querySelector('h1')).fontFamily,brand:getComputedStyle(document.querySelector('.login-brand')).fontFamily}));
 assert.match(fontRoles.body,/Prompt/i); assert.match(fontRoles.heading,/Kanit/i); assert.match(fontRoles.brand,/Mitr/i);
 await page.getByRole('button',{name:'เข้าสู่ระบบ',exact:true}).waitFor();
 await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({path:'.impeccable/review/login-desktop.png',fullPage:true});
 await page.getByLabel('ชื่อผู้ใช้',{exact:true}).fill('preview');
 await page.getByLabel('รหัสผ่าน',{exact:true}).fill('test-only');
 await page.getByRole('button',{name:'เข้าสู่ระบบ',exact:true}).click();
 await page.getByText('เริ่มต้นจากเทรดแรกของคุณ').waitFor();
 await page.locator('nav').getByRole('button',{name:'Leaderboard'}).click();
 const podium=page.getByRole('region',{name:'อันดับสูงสุด'});
 await podium.waitFor();
 await page.locator('[role="table"] img').evaluate(img=>img.decode());
 await podium.locator('img').evaluate(img=>img.decode());
 assert.equal(await page.getByRole('row').count(),5);
 assert.doesNotMatch(await podium.innerText(),/32|24|18 trades/);
 assert.equal(await podium.getByText('+$700',{exact:true}).count(),1);
 assert.equal(await podium.getByText('−$160',{exact:true}).count(),1);
 assert.deepEqual(await page.getByRole('columnheader').allTextContents(),['#','Member','Net P&L','Trades']);
 for(const width of [1440,320,390]){
   await page.setViewportSize({width,height:900});
   assert.ok(await page.locator('[role="table"] img').isVisible());
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.screenshot({path:'.impeccable/review/board-'+width+'.png',fullPage:true});
 }
 await page.getByRole('button',{name:'Members',exact:true}).click();
 assert.equal(await page.getByRole('row').nth(1).getByText('Ann').count(),1);
 await page.getByLabel('สกุลเงินอันดับ').selectOption('THB');
 await page.getByText('+฿700',{exact:true}).waitFor();
 await page.getByLabel('กลับหน้าภาพรวม').click();
 await page.setViewportSize({width:1440,height:1000});
 await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({path:'.impeccable/review/desktop-empty.png',fullPage:true});
 await page.getByRole('button',{name:'บันทึกเทรดแรก',exact:true}).click();
 await page.getByRole('button',{name:/สินทรัพย์ XAUUSD/}).click();
 await page.getByRole('option',{name:/EURUSD/}).waitFor();
 await page.screenshot({path:'.impeccable/review/asset-dropdown.png',fullPage:true});
 for (const symbol of ['EURUSD','USDJPY','BTCUSD','NAS100','US30','XAUUSD']) {
 if(process.env.UI_WEBKIT) await page.getByRole('option',{name:new RegExp(symbol)}).tap(); else await page.getByRole('option',{name:new RegExp(symbol)}).click();
 assert.equal(await page.locator('input[name=symbol]').inputValue(),symbol);
 if(symbol!=='XAUUSD') await page.locator('.asset-trigger').click();
 }
 assert.equal(await page.locator('input[name=fees]').count(),0);
 await page.getByRole('button',{name:'สร้างกลยุทธ์',exact:true}).click();
 await page.getByLabel('ชื่อกลยุทธ์ใหม่',{exact:true}).fill('Pullback');
 await page.getByRole('button',{name:'เก็บไว้ใช้',exact:true}).click();
 await page.locator('#strategy-select').selectOption('Pullback');
 await page.locator('#trade-image-file').setInputFiles({name:'chart.png',mimeType:'image/png',buffer:Buffer.from(image.split(',')[1],'base64')});
 await page.getByLabel('ราคาเข้า',{exact:true}).fill('2600');
 await page.getByLabel('ราคาออก',{exact:true}).fill('2610');
 await page.getByLabel('ขนาด',{exact:true}).fill('0.1');
 await page.getByLabel('กำไร / ขาดทุนสุทธิ',{exact:true}).fill('125');
 
 await page.getByRole('button',{name:'บันทึกเทรด',exact:true}).click();
 await page.getByRole('button',{name:'ดูและแก้ไข XAUUSD'}).waitFor();
 assert.equal(trades[0].net_pnl_cents,12500);
 await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({path:'.impeccable/review/desktop.png',fullPage:true});
 for(const width of [390,360]){
  await page.setViewportSize({width,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow');
  await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({path:`.impeccable/review/mobile-${width}.png`,fullPage:true});
 }
 await page.getByRole('button',{name:'ปฏิทิน',exact:true}).click();
 await page.getByRole('button',{name:new RegExp(month+'-03')}).click();
 assert.equal(await page.locator('.calendar-trade-count').textContent(),'1 รอบ');
 await page.getByText('เทรดทั้งหมด 1 รอบ',{exact:true}).waitFor();
 await page.getByRole('button',{name:new RegExp(month+'-04')}).click();
 await page.getByText('ไม่มีรายการเทรดในวันนี้',{exact:true}).waitFor();
 await page.getByRole('button',{name:new RegExp(month+'-03')}).click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Calendar has no horizontal overflow');
 await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({path:'.impeccable/review/mobile-calendar.png',fullPage:true});
 await page.getByRole('button',{name:'ประวัติเทรด',exact:true}).click();
 await page.getByRole('button',{name:'ดูและแก้ไข XAUUSD'}).click();
 assert.equal(await page.locator('#strategy-select').inputValue(),'Pullback');
 await page.getByLabel('กำไร / ขาดทุนสุทธิ',{exact:true}).fill('150');
 await page.getByRole('button',{name:'สลับกำไรหรือขาดทุน'}).click();
 assert.equal(await page.locator('#net-pnl').inputValue(),'-150');
 await page.getByRole('button',{name:'ลบกลยุทธ์ที่เลือก',exact:true}).click();
 await page.getByRole('button',{name:'ยืนยันลบกลยุทธ์',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#strategy-select').value==='');
 assert.equal(strategies.length,0);
 await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({path:'.impeccable/review/mobile-form.png',fullPage:true});
 await page.getByRole('button',{name:'บันทึกเทรด',exact:true}).click();
 assert.equal(trades[0].net_pnl_cents,-15000);
 await page.getByRole('button',{name:'ดูและแก้ไข XAUUSD'}).click();
 await page.getByRole('button',{name:'ลบรายการนี้',exact:true}).click();
 await page.getByRole('button',{name:'ยืนยันลบรายการ',exact:true}).click();
 await page.getByText('เริ่มต้นจากเทรดแรกของคุณ').waitFor();
 await page.getByRole('button',{name:'บัญชี',exact:true}).click();
 await page.getByLabel('ชื่อที่แสดง',{exact:true}).fill('Journal owner');
 await page.getByLabel('ไฟล์รูปโปรไฟล์',{exact:true}).setInputFiles({name:'avatar.png',mimeType:'image/png',buffer:Buffer.from(image.split(',')[1],'base64')});
 await page.getByRole('button',{name:'บันทึกโปรไฟล์',exact:true}).click();
 await page.getByText('บันทึกโปรไฟล์แล้ว',{exact:true}).waitFor();
 assert.equal(profile.display_name,'Journal owner'); assert.ok(profile.avatar_path);
 await page.getByRole('button',{name:'เปิดบัญชี'}).locator('img').waitFor();
 for(const width of [1440,390,360]){
   await page.setViewportSize({width,height:900});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Profile has no horizontal overflow');
   await page.evaluate(()=>window.scrollTo(0,0)); await page.screenshot({path:`.impeccable/review/profile-${width}.png`,fullPage:true});
 }
 await page.getByRole('button',{name:'ภาพรวม',exact:true}).click();
 await page.getByRole('button',{name:'บัญชี',exact:true}).click();
 assert.equal(await page.getByLabel('ชื่อที่แสดง',{exact:true}).inputValue(),'Journal owner');
 await page.getByRole('button',{name:'ลบรูปโปรไฟล์',exact:true}).click();
 await page.getByText('นำรูปโปรไฟล์ออกแล้ว',{exact:true}).waitFor();
 assert.equal(profile.avatar_path,null);
 await page.getByRole('button',{name:'ออกจากระบบ',exact:true}).click();
 await page.getByRole('button',{name:'เข้าสู่ระบบ',exact:true}).waitFor();
 assert.equal(trades.length,0);assert.deepEqual(errors,[]);
 console.log('PASS: login, empty state, create/edit/delete, report, calendar, asset dropdown, saved strategy, image upload/thumbnail, profile name/avatar save/remove, logout, 1440/390/360 layouts; browser API data mocked, no real trades created.');
}finally{await browser.close();}


