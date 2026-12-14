# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: parent-gallery-browser.spec.mjs >> activities are scoped to the selected child
- Location: tests/parent-gallery-browser.spec.mjs:425:1

# Error details

```
Error: Channel closed
```

```
Error: page.goto: Target page, context or browser has been closed
Call log:
  - navigating to "http://127.0.0.1:4178/parent/gallery", waiting until "load"

```

```
Error: browserContext.close: Target page, context or browser has been closed
```