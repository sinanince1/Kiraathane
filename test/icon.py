import asyncio
from playwright.async_api import async_playwright
async def main():
    svg=open('/tmp/icon.svg').read()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for n in (192,512):
            pg = await b.new_page(viewport={'width':n,'height':n}); await pg.set_content(f'<body style="margin:0">{svg.replace("<svg ", f"<svg width={n} height={n} ")}</body>'); await pg.screenshot(path=f'docs/icon-{n}.png'); await pg.close()
        await b.close()
asyncio.run(main())
