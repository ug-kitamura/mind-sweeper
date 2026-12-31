## Context

None of the first four can be seen in the real Obsidian from where this was written. Each was reproduced on the test harness first, the formula with the real MathJax (4 with its TeX font, as in Obsidian 1.16.2, and 3): its picture shows the same cut as the picture made in Obsidian. What was then read there with the developer tools agrees: the canvas of the video cannot be read back, and the pop-out window is in quirks mode with the dot 7.8px too high.

## Decisions

### Formulas: embed MathJax's fonts, and only these

MathJax gives every character a box from the measures of its own font, and lets the line have no height with a font made for that (`MJXZERO`). In a picture without these fonts another font takes their place, the characters sink, and MathJax 4 cuts each of them at its box (`clip-path`). So the fonts are needed, and no rule of CSS can stand in for them.

`getFontEmbedCSS` of `html-to-image` embeds the fonts that an element uses. It is given an empty element whose fonts are the `MJX…` names found in the formulas of the copy. It is told to read only style elements, where MathJax puts its rules: a style sheet with an address that the page may not read would be fetched.

Not chosen: `skipFonts: false` (it embeds the fonts of the theme too, which the spec forbids, and may go to the network); turning off the cutting on the copy (the letters would still be other ones at other places).

### Videos and gifs: `crossorigin`, with the plain way behind it

A canvas painted from a file of the vault cannot be read back, because the vault has another origin than the app. The export could not read it and left it out. With `crossorigin="anonymous"` the browser asks for the file as one that may be read. Obsidian's answers allow this for images, which the drawing tool fetches the same way; that they do for videos is to be seen in the real app. If the file is refused, the `error` event comes and the address is set again without the attribute, so a thumbnail can never be lost by this.

Not chosen: reading the whole file (`readBinary`) as for the copies of images, because a video can be very large. Outside addresses are left as they are: asking there again would double the requests.

### The dot: an empty text in its line

In quirks mode a line without text has no strut, so its height is that of the dot, and the dot is at the top. A zero-width space before the dot is a text; the line gets the height and the baseline it has in standards mode, where nothing changes.

Not chosen: a doctype for the window (it belongs to Obsidian); a fixed distance from the top (the place was measured from the baseline on purpose, so that it does not depend on the font).

### The help and the viewer: an element of the map instead of a document

Both get the root of the map and read `ownerDocument` when they open.

### Blank thumbnails: new canvases after a move

Read in Obsidian (Windows): the thumbnails stay blank after the tab was dragged back, a picture exported meanwhile has them, and folding and unfolding brings them back. So what was painted is still in the canvases, and the browser does not show it. Moving canvases between two windows of the test browser did not show this, with and without a (software) graphics processor, so the cause inside the browser is not known.

What helps is known: folding and unfolding puts new canvases there. The same is now done after every move, painting each new canvas from the old one. Obsidian's `onWindowMigrated` tells of a move once the element is shown in the other window.

Not chosen: drawing the nodes again (it would load the thumbnails without a copy anew, and throw away rendered Markdown); showing the pictures in `<img>` elements (they load asynchronously, which the reduced copies are there to avoid).

## Risks

- That new canvases made right after the move are shown is to be seen in the real app; those made later are.

- A formula in a picture takes the time to load a few fonts of 5 to 40 KB each from the app's own files.
- In quirks mode a code block is also about 2px lower than in the main window. It is not noticeable, and it is left as it is.
