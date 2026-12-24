import {chromium} from 'playwright-core';
const browser=await chromium.launch({headless:true,channel:'chrome'});
const page=await browser.newPage();
page.on('console',message=>console.log('CONSOLE',message.type(),message.text()));
page.on('pageerror',error=>console.log('PAGEERROR',error.message));
await page.goto('http://127.0.0.1:4188/vtt/',{waitUntil:'networkidle'});
console.log('TITLE',await page.title());
console.log('BODY',(await page.locator('body').innerText()).slice(0,600));
await browser.close();
