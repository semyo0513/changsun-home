"""화면 조작 검사. 저장소 폴더를 8791 포트로 연 뒤: python test/ui.test.py [주소]"""
import asyncio, json, math, sys
from playwright.async_api import async_playwright
B = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8791/'
bad = []
def ok(name, v):
    print('통과' if v else '실패', name); 
    if not v: bad.append(name)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome')
        async def page(url, route=None, w=1366, h=768, **kw):
            c = await b.new_context(viewport={'width': w, 'height': h}, locale='ko-KR', **kw); g = await c.new_page(); g.errs = []
            g.on('pageerror', lambda e: g.errs.append(str(e)))
            if route: await g.route('**/script.google.com/**', route)
            await g.goto(B + url); await g.wait_for_timeout(1500); return g
        title = lambda g: g.inner_text('.now h2')
        async def controls():
            g = await page('#/market'); first = await title(g)
            await g.keyboard.press('ArrowRight'); await g.wait_for_timeout(900); second = await title(g); ok('화살표로 넘기기', second != first)
            box = await g.locator('.stage .rail').bounding_box(); x, y = box['x'] + box['width'] / 2, box['y'] + 80
            await g.mouse.move(x, y); await g.mouse.down()
            for i in range(12): await g.mouse.move(x - i * 30, y); await g.wait_for_timeout(16)
            await g.mouse.up(); await g.wait_for_timeout(1500)
            v = int(await g.input_value('.scrub')); ok(f'끌어서 넘기기(1→{v})', v >= 3); ok('끌기는 열기가 아님', not await g.locator('.back').is_visible())
            await g.mouse.click(x + box['height'] * .85, y); await g.wait_for_timeout(1000); ok('옆 커버 누르면 가운데로', int(await g.input_value('.scrub')) > v)
            w = await g.locator('.wheel').bounding_box(); cx, cy = w['x'] + 88, w['y'] + 88; v = int(await g.input_value('.scrub'))
            await g.mouse.move(cx, cy - 66); await g.mouse.down()
            for a in range(-90, 91, 6): await g.mouse.move(cx + 66 * math.cos(math.radians(a)), cy + 66 * math.sin(math.radians(a))); await g.wait_for_timeout(16)
            await g.mouse.up(); await g.wait_for_timeout(1500); n = int(await g.input_value('.scrub')); ok(f'휠 돌리기({v}→{n})', n - v >= 9); ok('돌린 뒤 버튼이 눌리지 않음', not await g.locator('.menu').is_visible())
            await g.mouse.click(x, y); await g.wait_for_timeout(700); ok('가운데 커버 누르면 뒤집힘', await g.locator('.back').is_visible() and await g.inner_text('.back h3') == await title(g))
            await g.keyboard.press('Escape'); ok('Esc로 닫기', not await g.locator('.back').is_visible())
            await g.click('.w-menu'); await g.click('.menu li:has-text("음악 생성") button'); await g.wait_for_timeout(700)
            ok('분류 고르기', '음악 생성' in await g.inner_text('.count') and '음악 생성' in await g.inner_text('.kind'))
            await g.keyboard.press('ArrowRight'); await g.wait_for_timeout(1300); t = await title(g); u = g.url; h2 = await page('#' + u.split('#', 1)[1]); ok('주소로 같은 자리 열기', await title(h2) == t)
            await g.fill('.tools input', '없는도구zzz'); await g.wait_for_timeout(500); ok('빈 결과 안내', await g.locator('.none').is_visible())
            await g.click('.none button'); await g.wait_for_timeout(500); ok('전체로 되돌리기', '305' in await g.inner_text('.count') or '전체' in await g.inner_text('.count'))
            await g.fill('.tools input', '엔트리'); await g.wait_for_timeout(900); ok('검색', '엔트리' in await g.inner_text('tbody'))
            await g.fill('.tools input', ''); await g.wait_for_timeout(500); await g.locator('tbody tr:nth-child(200) button').click(); await g.wait_for_timeout(1500); ok('목록에서 멀리 이동', await g.input_value('.scrub') == '199' and (await g.locator('.cover').count()) <= 17)
            await g.click('.w-play'); await g.wait_for_timeout(3600); ok('자동 넘기기', int(await g.input_value('.scrub')) >= 200); await g.click('.w-play'); ok('콘솔 오류 없음 ' + str(g.errs + h2.errs), not g.errs + h2.errs)
        async def hostile():
            evil = {'ok': True, 'data': {'tools': [{'category': '<b>x</b>', 'name': '<img src=x onerror=window.pwn=1>', 'desc': '<script>window.pwn=1</script>', 'example': '', 'how': '', 'link': 'javascript:window.pwn=1', 'subjects': '', 'pros': '', 'cons': '', 'ref': 'javascript:window.pwn=1'}], 'apps': [{'name': 'a', 'category': 'c', 'desc': '', 'link': 'javascript:window.pwn=1', 'image': '"><img src=x onerror=window.pwn=1>'}], 'library': []}}
            g = await page('#/market', lambda r: r.fulfill(json=evil)); await g.click('.w-ok'); await g.wait_for_timeout(600)
            ok('도구 하나, 스크립트 글자로만', await g.evaluate('window.pwn===undefined') and '<img' in await title(g)); ok('위험한 주소 버림', await g.locator('a[href^="javascript"]').count() == 0)
            await g.goto(B + '#/apps'); await g.wait_for_timeout(400); ok('웹앱 위험한 주소 버림', await g.locator('a[href^="javascript"]').count() == 0 and await g.evaluate('window.pwn===undefined'))
            await g.goto(B + '#/library'); await g.wait_for_timeout(300); ok('빈 자료실 안내', '아직' in await g.inner_text('main')); ok('오류 없음 ' + str(g.errs), not g.errs)
        async def offline():
            g = await page('#/market', lambda r: r.abort()); ok('시트가 끊겨도 저장본으로 동작', len(await title(g)) > 0 and '저장된 목록' in await g.inner_text('#status'))
        async def calm():
            g = await page('#/market', reduced_motion='reduce'); await g.keyboard.press('ArrowRight'); await g.wait_for_timeout(60); ok('움직임 줄이기', await g.input_value('.scrub') == '1')
        async def sizes():
            for w, h in [(320, 640), (390, 844), (768, 1024), (1366, 640), (1920, 1080)]:
                g = await page('#/', None, w, h); o = []
                for r in ['#/', '#/market', '#/apps', '#/library']:
                    await g.goto(B + r); await g.wait_for_timeout(500); o.append(await g.evaluate('document.documentElement.scrollWidth-innerWidth'))
                ok(f'{w}px 가로 넘침 없음 {o}', max(o) <= 0)
        await asyncio.gather(controls(), hostile(), offline(), calm(), sizes()); await b.close()
asyncio.run(main()); print('실패:', bad or '없음'); sys.exit(bool(bad))
