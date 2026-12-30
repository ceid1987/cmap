// Makes every page of a browser one of a returning visitor, who is not shown the controls. newVisitor() gives a page that is
const KEY='conflict-atlas:controls-seen',mark=k=>{try{localStorage.setItem(k,1)}catch{}};
export function returning(browser){const page=browser.newPage.bind(browser),context=browser.newContext.bind(browser);
  browser.newPage=async o=>{const p=await page(o);await p.addInitScript(mark,KEY);return p};
  browser.newContext=async o=>{const c=await context(o);await c.addInitScript(mark,KEY);return c};
  browser.newVisitor=context;return browser}
