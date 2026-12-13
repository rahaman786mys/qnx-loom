import asyncio
import shutil
from pathlib import Path

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
FRAMES = HERE / "frames"
DURATION = 152.0
FPS = 30


async def main():
    shutil.rmtree(FRAMES, ignore_errors=True)
    FRAMES.mkdir(parents=True)
    total = int(DURATION * FPS)
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={"width": 1600, "height": 900}, device_scale_factor=1.2)
        await page.goto((HERE / "video.html").as_uri())
        await page.wait_for_timeout(400)
        for index in range(total):
            t = index / FPS
            await page.evaluate(f"seek({t})")
            await page.screenshot(
                path=FRAMES / f"frame-{index:05d}.jpg",
                type="jpeg",
                quality=92,
            )
            if index % 300 == 0:
                print(f"{index}/{total}", flush=True)
        await browser.close()
    print(f"{total} frames")


if __name__ == "__main__":
    asyncio.run(main())
