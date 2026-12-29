import {preview} from "vite";
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const server=await preview({preview:{host:"127.0.0.1",port:4188,strictPort:true}})
const browser=await chromium.launch({channel:"chrome"})
try{
const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1.25})
page.setDefaultTimeout(4000)
const errors=[]
page.on("pageerror",e=>errors.push(e.message))
await page.addInitScript(()=>{window.__TAURI_INTERNALS__={metadata:{currentWindow:{label:"main"},currentWebview:{label:"main"}},transformCallback:()=>1,invoke:async(cmd,args)=>args?.action==="studio_status"?null:[],convertFileSrc:p=>p};window.__TAURI_EVENT_PLUGIN_INTERNALS__={unregisterListener(){}}})
await page.goto("http://127.0.0.1:4188")
await page.waitForSelector(".timeline")
await page.keyboard.press("Control+k")
await page.getByLabel("Find command").fill("settings")
await page.keyboard.press("Enter")
await page.waitForSelector("h2:text('Settings')")
await page.keyboard.press("Escape")
await page.getByLabel("Resize library").press("ArrowRight")
await page.getByLabel("Navigation language").selectOption("bn")
await page.getByTitle("Toggle theme").click()
await page.reload()
await page.waitForSelector('[data-theme="light"] nav[lang="bn"]')
assert.equal(await page.getByLabel("Resize library").getAttribute("aria-valuenow"),"24")
await page.getByTitle("Toggle theme").click()
await page.getByLabel("Navigation language").selectOption("en")
await page.evaluate(()=>document.fonts.ready)
await page.screenshot({path:"samples/studio.png"})
assert.deepEqual(errors,[])
console.log("Studio workflow passed")
}finally{await browser.close();server.httpServer.close()}
