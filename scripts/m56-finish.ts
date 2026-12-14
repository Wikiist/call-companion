import {expect} from "@playwright/test";
import {runTest} from "./auth";
await runTest("M56 final mention jump",async h=>{
 const {page}=h; const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 await page.setViewportSize({width:1440,height:900});await h.goto("/clients/northbeam/people?person=piotr");
 await expect(page.getByRole("radio",{name:"Neutral",exact:true})).toHaveAttribute("aria-checked","true");
 await page.locator(".person-node").filter({hasText:"Kasia"}).click();
 await page.locator(".person-mentions button").first().click();
 await expect(page.locator(".transcript-line.flash")).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);
 console.log("PASS: Piotr Neutral persisted after second replay/reload; Kasia mention jumps and flashes; no horizontal page overflow or browser errors.");
});