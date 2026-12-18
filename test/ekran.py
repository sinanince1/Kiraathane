import asyncio, sys
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8123/index.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':400,'height':860}, device_scale_factor=1.5)
        errs=[]; pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and 'ses/' not in m.text and '404' not in m.text else None); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(URL); await pg.wait_for_selector('[data-is=giris]')
        await pg.click('[data-is=giris]'); await pg.wait_for_selector('.takimsec'); await pg.click('.takimsec button:has-text("Adana Heat")'); await pg.wait_for_timeout(300); await pg.screenshot(path='test/t0.png'); await pg.click('[data-is=confirm]')
        await pg.wait_for_selector('.mac'); await pg.wait_for_timeout(500); await pg.screenshot(path='test/a1.png'); await pg.locator('.special').scroll_into_view_if_needed(); await pg.wait_for_timeout(300); await pg.screenshot(path='test/a2.png')
        await pg.click('[data-o="8_7_12|ms_2"]'); await pg.click('[data-ac="8_11_14"]'); await pg.click('[data-o="8_11_14|sk_1_6"]'); await pg.click('.ozelk [data-o] >> nth=1'); await pg.wait_for_timeout(500)
        await pg.click('#bar'); await pg.wait_for_selector('.fis'); await pg.fill('#tutar','120'); await pg.click('[data-is=bas]'); await pg.wait_for_selector('.kupon.yeni'); await pg.wait_for_timeout(11000)
        await pg.click('[data-tab=kahve]'); await pg.wait_for_selector('.kupon'); await pg.wait_for_timeout(500); await pg.screenshot(path='test/a4.png')
        await pg.click('.kupon[data-detay] >> nth=1'); await pg.wait_for_selector('.ciklar'); await pg.click('[data-cik="patates"]'); await pg.wait_for_timeout(600); await pg.screenshot(path='test/a5.png'); await pg.wait_for_timeout(1200); await pg.screenshot(path='test/a6.png')
        await pg.click('[data-is=kapat]'); await pg.click('[data-tab=lig]'); await pg.wait_for_selector('table'); await pg.wait_for_timeout(400); await pg.screenshot(path='test/a7.png'); await pg.click('[data-is=toren]'); await pg.wait_for_selector('#toren:not([hidden])'); await pg.wait_for_timeout(900); await pg.screenshot(path='test/a8.png'); await pg.click('[data-is=torenKapat]'); await pg.click('[data-tab=kuponlar]'); await pg.wait_for_timeout(500); await pg.screenshot(path='test/a9.png')
        print('kasa:', (await pg.inner_text('#kasa')).replace('\n',' '), '| fx kalan:', await pg.evaluate("document.querySelectorAll('#fx > *').length"), '| hatalar:', errs)
        await b.close()
asyncio.run(main())
