# InkNote

A notebook with an endless vector canvas, pressure-sensitive ink, nested pages, tables, code boxes, equations, diagrams, PDF annotation and offline handwritten-math solving. Dark theme by default.

## Install

1. Open this folder and double-click **Install InkNote.bat**.
2. If Windows shows a blue "Windows protected your PC" box, click **More info**, then **Run anyway**.
3. Click **Install** in the setup window.

InkNote installs as its own app (InkNote.exe) with everything it needs inside this folder, so nothing is downloaded and no browser is involved. When setup finishes, InkNote is in your Start menu and on your Desktop. No administrator password is needed. Pages you made with the earlier Edge-based version are brought over the first time the new app starts. The window title shows the version (for example InkNote 1.4), so you can tell an update has taken effect.

To update later, replace the files in this folder with the new ones and run **Install InkNote.bat** again; your pages stay as they are. To remove the app, double-click **Uninstall InkNote.bat**. If you only want to try it without installing, double-click **Start InkNote.bat**.

Pages are saved automatically on this computer. Use **File > Back up all** now and then to keep a copy, and **File > Import** to bring one back.

## Pages

The side panel lists your pages. Pages can sit inside other pages: hover a page and press **+** to add one inside it, or drag a page onto another. Drag between pages to reorder, and right-click a page (or press **⋯**) to rename, duplicate, move, export or delete it. Drag the edge of the panel to resize it, and use the **☰** button at the top left to hide it. The small arrow at the right of the tab row (or Ctrl+F1, or a double-click on a tab) hides the toolbar; while it is hidden, clicking a tab shows it briefly.

## Pen, mouse and touch

Write with the Surface Pen and it inks straight away, whatever tool is selected. With the mouse, a click gives you a text cursor at that spot and a drag draws a selection box around ink, text, pictures and shapes; drag the selection to move it, drag its round handle to resize it, or press Delete. The **Select** tool draws a free-form lasso instead. Fingers move and pinch-zoom the page, and your palm is ignored while the pen is in use. The eraser end of the pen erases and the barrel button lassos. Untick **Smart pen** on the Draw tab if you prefer to switch tools yourself (the mouse then draws with the chosen pen).

Pens respond to pressure, tilt and speed: strokes start and end finer, a light touch gives a thinner or fainter line, and fast strokes thin out. Click a selected pen again, or **Brush settings**, to tune every part of this with a live preview, and **Add pen** to keep your own.

**Select, then move.** Text boxes, pictures, tables and code boxes move only after they are selected, so panning with a finger never drags one by mistake. With a finger, tap the box (or its top bar) to select it, then drag it. Change this under Draw > Move boxes: Select first (finger), Select first (always, also for mouse and pen) or Drag at once.

**Insert space** (Draw or Insert tab, shortcut G). Like OneNote: drag down from any line to push everything below it further down, or drag sideways to push everything to its right. Drag the other way to close up empty space (it stops before anything reaches the line). Click the button again to fix the direction to up/down or left/right; by default it follows your first movement. One undo step undoes it.

## Shortcuts, quick wheel and panels

Press **F1** (or **View > Shortcuts**) for the shortcut sheet. Every action has a default key, for example T type, S select, E eraser, 1 to 9 for the pens, [ and ] to step through pens, Ctrl+N for a new page, Ctrl+Shift+N for a page inside the current one, F11 for full screen and Alt+Up / Alt+Down to move between pages. Click any key in the sheet to change it; **Restore defaults** puts them back. Single-letter keys are ignored while you are typing text.

The quick wheel is a ring of your favourite actions around the pointer. Open it with **Q**, with the ◎ button on the tool panel, or by holding the pen's side button and tapping the page twice. Tick "wheel" next to an action in the shortcut sheet to add it (up to 10).

The tool panel holds the tools, your pens and undo/redo. Its **⋯** button (or the View tab) sticks it to the right or left edge, makes it float so you can drag it anywhere, or hides it; Ctrl+. shows and hides it. The pages panel can be moved to the right side from the same place.

The tool panel can be changed to suit you. Drag its grip (the dots at the top) to move it: the left and right edges light up, drop it there to stick it, or drop it anywhere else to leave it floating. Click a tool or pen that is already selected to open its settings (pen size, opacity and colour; eraser type and size; how the mouse selects; laser colour and trail time). Right-click a button to remove it, and tick **panel** next to any action in the shortcut sheet to add it.

The **Laser** pen (L) draws a glowing trail for presenting that fades after a moment and is never saved. Any pen can do the same: click the selected pen to open its menu and set **Ink disappears**. That menu also holds the pen's thickness, colour and opacity, with **All brush settings** for everything else. **Fill** (F) pours colour into a closed area of ink; click Fill again to choose the colour. With **Hold to straighten** on, draw a line, circle or box and keep the pen still for a moment at the end to turn it into a clean shape. The tool panel can stick to any of the four sides or float beside them: drag its grip and drop it on one of the highlighted areas. To delete or export several pages at once, Ctrl+click or Shift+click them in the pages panel (or choose Select from a page's menu). **Draw > Smoothing** evens out small wobbles as you draw; to clean up strokes you already wrote, select them, right-click and choose **Smoother**. A mouse drag always selects with a box unless you choose the freehand loop in the Select tool's settings.

**Layers** (Draw tab, the panel button, or Ctrl+L) works like a drawing app. Each layer holds its own ink, text, pictures, tables and shapes. Add, duplicate, merge down or delete layers; drag them to reorder; click the eye to hide one and the lock to protect it; set its opacity; double-click a name to rename it. New things go on the highlighted layer. To move something to another layer, select it, right-click and choose **Move to layer**.

To give any tool, pen or toolbar button a shortcut, right-click it and choose **Shortcut**, then press the keys. If the keys are already used, InkNote says by what and asks you to press them again to move them.

While the pen hovers, the pointer shows the pen's real tip (its size, shape and angle, in its colour) whenever touching down would write, even while you are typing; moving the mouse brings back the normal pointer.

**Pen response** (Draw tab): **Fastest pen** (the default) draws ink as soon as Windows reports the pen and skips each pen's stabilizer. Where Windows and the graphics driver support it, Windows itself draws the last stretch of ink up to the nib in the screen compositor (the low-latency path Edge and OneNote use); otherwise InkNote draws a little ahead of the nib using Windows' pen prediction. **Steady pen** uses the stabilizer for calmer lines with a little lag. For the very lowest delay also set Smoothing to off.

**Search everything** (**Ctrl+K**, or the Search box at the top): type a few letters to find any tool or command (with its shortcut; click the key to change it), toolbar buttons, settings, pens, pages, and what is on the open page: text, tables, shapes, comments, PDF pages and bookmarks. Enter opens the result. Start with **>** for tools only, **#** for pages, **@** for things on this page. Right-click a tool in the results to put it on the tool panel or on a bar of its own.

**Tools go where you want them.** Every tool on the tool panel and on the small bars (like the zoom bar) can be dragged: along its bar to reorder it, onto another bar or the tool panel to move it there, or onto an empty spot of the page to start a new small bar (the spots light up while you drag; Esc puts it back). Pull a toolbar button down onto the page to put a copy of it on a bar. Right-click a tool or a bar's grip to add a tool, move or remove it, or put the bars back as they were.

**Animations** (View tab, or search "animations"): **Lively** (springy menus, cards and buttons, a soft fade between pages), **Calm** (short and quiet) or **Off**.

## Right-click menus

Right-click (or press and hold) gives the actions that fit what is under the pointer: text gets cut, copy, paste, size, color, highlight and "turn into"; a selection of ink gets recolor, thinner, thicker, duplicate and solve; pictures, tables, code boxes, shapes and connector lines each get their own; the empty page offers paste and insert at that spot. Selecting text also shows a small formatting bar above it.

## PDFs and documents

**File > Open PDF** (or drop a PDF on the window) turns each PDF page into a sheet of paper. Write, highlight, type and add pictures or shapes anywhere on or around the sheets; the PDF stays sharp however far you zoom. **File > New document** starts a blank paper document, and **Add a sheet** under the last sheet adds more. These pages stay white even in the dark theme; any page can be switched to white with **View > White paper**.

In a PDF, the Type tool (with a mouse) or **Select text** (X, in the Draw tab; works with the pen too) selects the PDF's own words. A small bar appears to copy them, highlight, underline or strike them through, or edit them. **Ctrl+F** finds words in the PDF and in your typed text, with Enter and Shift+Enter to step through matches. To change PDF text, double-click it (or select some and choose **Edit text**): the whole paragraph becomes editable exactly where it was, in the PDF's own font, size, colour, line spacing and width, with the cursor where you clicked. The old words are covered with the matching background. They are hidden, not deleted: anyone with the exported file can still select or copy them, so don't use this to remove private information. If you type a letter the PDF's font doesn't include, a similar font is used for that letter.

On PDF and document pages, a bar at the bottom shows the page number: ‹ and › (or Page Up / Page Down) move between pages and the bookmark button bookmarks the place you are looking at (Ctrl+Shift+B). **Pages** (Ctrl+G, or click the page number) shows thumbnails and a go-to-page box. Right-click anywhere on a PDF to bookmark that spot, go to a page, or change the view: **Separate pages**, **Continuous** (no gaps) or **Two pages side by side** (everything you drew or typed moves with its page). Big PDFs open quickly: each page first appears as a quick soft preview, then sharpens, and the pages just ahead of and behind where you are load in the background, so scrolling rarely shows an empty page. **Bookmarks** (Ctrl+Shift+K) is a tree like the bookmarks in Acrobat or Edge: click one to jump to it, double-click (or F2) to rename, drag one onto another to nest it, right-click for more, and Delete removes it. When a PDF is opened, its own bookmarks come in automatically (or press **From PDF**); when you export, your bookmark tree is saved into the PDF as standard bookmarks that any PDF reader shows.

**Panes.** The Navigator (your list of pages), Pages (a PDF's pages), Bookmarks and Layers are panes that you arrange yourself. Show or hide each one from its button on the tool panel, the View tab, or its shortcut (Ctrl+\, Ctrl+G, Ctrl+Shift+K, Ctrl+L). Drag a pane by its title: drop it on the outer edge of the window to dock it on that side; drop it on another docked pane to share its place (its middle: above or below it; its sides: beside it in a new column), and drag the inner edge of a column to resize it; on the dotted areas just inside the page to float it beside that edge, or anywhere else to let it float freely (drag its corner to resize it). The ⋯ button offers the same choices. Unpin a docked pane (the pin button) to tuck it away as a tab on its side. Hovering a tab slides that pane out (and puts away any other one); moving off it tucks it away again. Clicking a tab keeps the pane out until you click the tab again; double-clicking a tab pins the pane open, and double-clicking its title tucks it away again. The toolbar works the same way when it is tucked away: click a tab to show it, click again to hide it, double-click to pin it, double-click again to tuck it away.

**Layout editor** (View > Layout…, or the tool panel's ⋯ menu) shows a small picture of the window around the canvas. Drag the Navigator, Pages, Bookmarks, Layers and the tool panel into a column with other panes, beside them, to Floating or to Hidden; a space opens where each one will land. Drag the line between two panes to give one more room (double-click it to even them out), pin or tuck panes, and choose where the small bars go. Start from a ready-made layout (Default, Writing, Reading PDFs, Drawing, Focus) or press **+ Save current…** to keep your own; right-click a saved layout (or its ⋯) to update it to the current arrangement, rename or delete it.

While you drag a pane by its title in the window itself, the other panes make room and a marked space shows exactly where it will go; press Esc to put it back. When two panes share a side, drag the line between them to make one taller (or wider on the top and bottom).

**Review** (the Review tab and the Review pane, Ctrl+Alt+R) works like Word's review tools, for text boxes. Times are shown exactly, as date and 24-hour time (11 Nov 2026, 19:45):
- *Who typed what and when* is always recorded. Hover any text to see who typed it and when, and who added and last edited the box. Turn on *Colour text by author* to tint each person's text in their colour. Set your name and colour with *Your name* (it asks the first time you use review features; your Windows user name is the starting point).
- *Track changes* (Ctrl+Shift+E): new text is underlined and removed text is struck through, in the author's colour, until it is accepted or rejected. *Show* switches between All markup, Simple markup (a bar beside changed boxes), No markup and Original. Use Previous / Next, Accept / Reject (or right-click a change), Accept all / Reject all, or accept or reject one person's changes. Ctrl+Z undoes every step.
- *Comments* (Ctrl+Alt+M): select text and add a comment, or add one with nothing selected to pin it on the page. Reply, edit, resolve or delete comments in the pane; hide them with *Show comments*.
- *Version history* (Ctrl+Alt+H): InkNote keeps versions of each page as you work (every 10 minutes by default, all from the last two hours, then one an hour for a week, one a day for three months, one a week after that) and any version you save with a name (*Save version*). Preview a version on the canvas without changing anything, compare it with now word by word, restore it (your current work is kept as a version first, and Ctrl+Z undoes the restore), or open it as a new page.
- *Ink, shapes and PDF edits*: everything you add to a page records who added it and when (shown when you select it or hover a text box). Words you change on a PDF (cover and retype) appear in the Changes list as "Changed PDF text old → new"; reject brings back the PDF's own words.
- *Sharing*: export pages (right-click a page > Export) and send the .inknote file. It carries everyone's names and colours and the page's version history. When someone sends a page back, opening it asks whether to update your page with their copy: what you had is kept as a version ("Before … was opened"), their copy is saved as "From …", and their typing shows as their tracked changes for you to accept or reject. Choose *Add as new copies* to keep both side by side.

**Ask Claude (Ctrl+J).** The Claude pane (Home or Review > Ask Claude, or *Ask Claude* on the little bar that appears when you select text) lets you type what you want: rewrite the selected text, fix grammar, summarise the page, make a table, draw a diagram, review your work, or ask a question. You watch Claude do it on the page: each step is listed in the pane as it happens, and every change is Claude's tracked change in Review. Follow-up messages continue the same conversation; + starts a new one; the square button (or Esc) stops. It uses your Claude account through Claude Code, a free helper from Anthropic: the first time, the pane installs it for you (with progress shown in the pane), then walks you through signing in once (choose your Claude subscription account) and checks it worked.

**Ask Claude next to your selection.** Select text boxes, shapes or ink (or some text) and a small *Ask Claude* button appears beside it (or press Ctrl+Shift+J). It opens a little prompt box right there with quick ideas (Improve, Shorten, Fix grammar, Bullet points, Explain for text; Tidy up, Summarise, Make a table, Diagram, Read my writing for items). Claude's progress and reply show in the box while the page changes; ask follow-ups there, or open the full Claude pane. Choose the model at the bottom of the pane.

**Claude in InkNote.** Review > **Connect Claude** adds InkNote as a connector in the Claude desktop app (quit Claude fully and open it again once). Then ask Claude, in the Claude app, to work on your InkNote page: rewrite the text you selected, edit wording in a text box, add text boxes with headings and lists, real tables, flowcharts and other diagrams, drawings, or comments, or read your page, PDF text and handwriting (Claude can look at the screen). You watch it happen: a small "Claude is working" sign shows, text is typed out, new things fade in and Claude's work glows briefly. Everything Claude does is in Review under the name Claude: text as tracked changes, added or removed things as changes you accept (keep) or reject (undo); Ctrl+Z also works. The connection only works on this computer, with a secret that changes each time InkNote starts; if InkNote is closed, Claude opens it.

**Saving PDFs.** On a PDF page, **Ctrl+S** (or File > Save PDF) saves your ink, highlights, typing and diagrams into the PDF file itself, like a PDF editor; Ctrl+Shift+S saves a copy elsewhere. Your additions are real vector drawings (sharp at any zoom) in their own PDF layer called "InkNote drawings", which other PDF apps can show or hide. The file also carries InkNote's own data, so when you open it in InkNote again everything comes back editable, not flattened. If the file is open in another app, close it there first or save a copy. Export as PDF makes a separate copy the same way, for every kind of page (note pages come back as note pages). Pen strokes are saved as a few smooth lines rather than many dots, so files stay small.

**Snapping and arranging.** When you move or resize text boxes, pictures, shapes or a selection, they snap to the edges and centres of other items, to the edges, margins and middle of PDF pages, to equal spacing between neighbours (the gap is shown) and to the canvas grid, with pink guides showing why. Hold **Alt** while dragging to move freely. The magnet button on the zoom bar turns snapping on or off (Ctrl+Shift+;); the small arrow next to it opens the options: what to snap to (other items, handwriting, centres, equal spacing, PDF pages and their margin, the grid), whether resizing snaps, distance labels, the arrange bar, magnet strength, how far the arrow keys move a selection (1 to 10 points or one grid step; Shift moves ten times as far) and the guide colour. Select two or more things to get the arrange bar: align left, centre, right, top, middle or bottom, spread out evenly across or down, and for shapes, same width or height. Handwriting moves as whole words.

**Canvas layout on PDFs.** Grids, dots and lines also show over PDF pages: choose in Canvas layout > Customize whether each page has its own grid starting at its corner, or one grid runs across the whole canvas.

**Trees.** The Navigator and Bookmarks show lines connecting each page or bookmark to the one it sits inside. Hover a line to highlight that whole branch; click it to fold the branch away.

**Page look for PDFs** (View > Page look, or right-click a PDF) changes how PDF pages look without touching the file: Original, Paper, Sepia, Mint, Dusk, Dark, Amber night, Slate, Black or High contrast. Pick one for when InkNote is light and another for when it is dark. Text and drawings are recoloured while keeping some of their colour (red headings stay reddish); pictures are found on the page and kept as they are, dimmed, tinted or grey, so photos are never turned into negatives. Adjust the background, text colour, how much colour is kept, and picture brightness for each look. Exported PDFs keep the original colours.

**Accent colour** (View > Accent) sets the colour of highlights across the app. It is a neutral grey unless you pick Blue, Teal, Green, Orange, Red, Pink, Purple or your own colour.

The Navigator has a **Find a page** box at the top; add pages with the + in its title or next to any page. To show or hide panes use their buttons, shortcuts or the Layout editor; to tuck the toolbar away double-click a tab (or Ctrl+F1). While it is tucked away, hovering a tab slides it out and moving away tucks it again; click a tab to keep it out.

**Reordering.** Drag a toolbar button along its group, a pen among the pens (in the toolbar or the tool panel), or a button along the tool panel to change the order; the order is remembered. In the Pages pane, drag a thumbnail to move a PDF page; right-click a page to move it, add a blank page after it or remove it. Everything you drew or typed on a page moves with it, bookmarks follow their page, and Ctrl+Z undoes it.

**Canvas layout.** View > Canvas layout picks the background: plain, ruled, ruled with a margin, Cornell notes, handwriting guide, grid, dots, crosses, isometric, isometric dots, hexagons or music staves. **Customize…** (next to Canvas color) sets the spacing of the primary lines, how many secondary lines sit between them (none for primary lines only, or up to 9), whether they adapt as you zoom or stay fixed to the page like printed paper, the level of detail, the strength of primary and secondary lines, thickness and colour. **Use for new pages** makes it the default.

The zoom bar and the page bar can be moved: drag the dots at their left end. Drop a bar on any corner or the middle of the top or bottom edge, on another bar to join them into one, or on the tool panel to put it there. They step aside if the floating tool panel is in the way.

With a mouse wheel (including free-spinning wheels such as the MX Master), the page glides instead of jumping a step at a time; turn this off with View > Smooth scrolling.

**File > Export as PDF** (Ctrl+P) asks where to save the PDF. For PDF pages, the original pages are kept exactly as they were (sharp, with selectable text) and your ink, highlights, typing and edits are laid on top. Document pages export one sheet per PDF page; an ordinary page exports as one sheet that fits everything on it. Typed text stays real text in the PDF. Pages of an imported PDF are exported as pictures of the original pages with your notes on top.

## Side by side

Two pages or files can be open next to each other, both fully live: scroll, zoom, type, write and select on either side at any moment, with nothing switching or reloading. Drag a tab onto the left or right half of the page (a dashed area shows where it will go), or right-click a tab or a page in the Navigator and choose **Put on the left** / **Put on the right**.

The tool panel, pens and settings are shared by both sides. The side you last clicked is the one the toolbar works on: formatting, inserting, undo, zoom buttons, shortcuts and the Properties, Layers, Pages, Bookmarks, Headings and References panes all follow it. **F6** moves between the sides from the keyboard.

The name tag at the top of the second side can be dragged across the middle to swap the sides; its buttons swap them and close that side (right-click it for more). Drag the divider to give one side more room, and double-click it for equal halves. Closing a page's tab also closes its side, and the view is kept when you close and reopen InkNote.

Text in shapes, labels on lines, slider values, page and layer names, bookmark and version names, and the words of a reference (right-click it > My own words) are now typed in place, exactly where and how they are shown, without a box opening around them.

## Rulers and guides

Turn rulers on with Shift+R or View > Rulers. The selected item's start, end and size are highlighted on both rulers, and a mark follows the pointer. Drag from the top ruler for a horizontal guide or from the left ruler for a vertical one; drag a guide to move it (it snaps to the selection's edges and middle), drag it back onto a ruler to remove it, double-click it to type an exact position, or right-click it for more. Items you move snap to guides. Guides are saved with each page.

Click the corner square for settings: units (pixels, points, millimetres, centimetres, inches), zero point (canvas, the PDF or Word page in view, or custom), size, how many marks, solid or see-through background, numbers, selection highlight and edge values, dashed edge lines on the page, highlight colour, pointer mark, crosshair, and guide options (show, snap, lock, colour, delete all). Drag from the corner to move the zero point; double-click the corner to put it back.

## Properties pane (Figma style)

Select a text box, picture, code box, table, shape, line or several things at once and the Properties pane shows the same sections and symbols as Figma: Position (alignment, X, Y, rotation, rotate 90°, flip), Layout (auto width, auto height or fixed size for text; W and H with the keep-proportions lock), Appearance (opacity, corner radius or each corner on its own, blend mode), Typography (font with live preview, weight, size, line height, letter spacing, alignment, and under the ¶ button decoration, case, paragraph spacing and indent), Fill, Stroke (colour, opacity, inside/center/outside, weight, dashes, caps and joins) and Effects (drop shadow, inner shadow, layer blur, background blur). Pictures also get Exposure, Contrast, Saturation, Temperature, Tint, black and white, and invert.

Every number is a field: type a value or a sum (120+40), or drag its icon or letter left and right to change it while you watch. Shift moves in steps of 10, Alt in 0.1; the arrow keys do the same inside a field. While you edit text, select some words first and the typography and colour change only those words. Shift+H and Shift+V flip the selection. Each change is one Undo step.

## Properties pane, sliders and lines

While a picture, a shape or a connector line is selected, a **Properties** pane appears beside the page and goes away again when nothing of the kind is selected. Everything in it changes the item at once, so you see the result on the page: for a picture its corners (sharp, rounded, circle), flip and turn, width, shadow or glow with their strength; for a line its path, style, thickness, colour, ends and label; for a shape its fill, outline, corners, see-through and text. It is a normal pane, so you can drag it to another side or float it, and **View > Properties pane** switches it off. Tables bring their own Table pane in the same way, and ER diagrams keep their live code panel (Edit as code).

Sliders across the app are shown as **ruler sliders**: the value sits in the middle of a strip of marks. Drag the strip left or right to change the value (hold Shift for fine steps), use the arrow keys, or click the value to type an exact number. **View > Sliders** switches back to the classic knob.

A connector whose two ends are almost level is drawn as one straight line instead of a line with a small step; switch this with **Straighten lines** in the snapping options (the arrow beside the magnet). The label on a line can be shown without its box, in bold or italic, larger or smaller and in a colour: right-click the line, or use the Properties pane.

## Word documents

**File > Open PDF / Word** (or drop a .docx file on the window, or open it from Windows with Open with) shows a Word document as pages of paper, like a PDF, but its text is real: with the Type tool, click anywhere in the document and type, delete, press Enter for a new paragraph, or select words and use the Home tab, the right-click menu or the little bar to make them bold, italic, underlined, coloured, highlighted, bigger or smaller, aligned, or a heading. Table cells are edited the same way. On top of the text you can write with the pen, highlight, add shapes, pictures, text boxes, comments and references exactly as on any other page, and the dark and reading page looks apply to it too.

**Ctrl+S** saves the Word file itself, so it opens in Word with your changes; **Ctrl+Shift+S** saves a copy. InkNote only rewrites the paragraphs you changed and leaves the rest of the file as Word made it: styles, pictures, tables, headers, footers, numbering and page setup stay untouched. Your ink, shapes and notes are stored inside the file in a part that Word keeps and ignores, so they come back when the file is opened in InkNote again (Word itself does not show them; use **File > Export as PDF** when someone needs to see the text together with your ink). While you work, changes are also kept automatically in your notebook, like everything else.

**Fonts** are shown as in Word. Office's newer fonts such as Aptos are not installed for other apps, so InkNote loads them from Office's own folder on this computer; if Office is not installed a close look-alike is used on screen. Fonts in the file are never changed by this.

**Headers and footers** are edited like the rest: click in one and type. The change is saved into the document's header or footer and shows on every page that uses it.

**Headings.** View > Headings (Ctrl+Alt+O) lists the document's headings like Word's navigation pane: click one to jump to it. Point at a heading in the document and click the small triangle on its left (or the arrow in the pane, or right-click > Fold this heading) to fold everything under it away; folded headings are saved the way Word saves them, so they open folded in Word too.

**Tables.** Drag the line between two columns to change their widths. Right-click a cell for rows and columns (add above, below, left, right; delete; even columns; delete table) and for colours of the cell, its row or the header row. All of this is saved into the Word table.

**Pictures.** Click a picture to select it, drag the round handle at its corner to resize it, press Delete to remove it, or right-click it for smaller, larger, fit width and original size.

**Dark pages.** Word pages follow the same page looks as PDFs (dark, sepia, and so on): right-click the page or the text and choose **Page look…**. Text is recoloured and pictures keep their own colours; the file itself is not changed.

A few things to know. Text that no longer fits on a page moves to the next page between paragraphs and table rows, so pages keep their size; the exact line where a page ends can still differ a little from Word. A paragraph that holds special content InkNote cannot rewrite safely (for example a footnote mark in the middle of changed text) shows a dotted outline when you point at it and is left exactly as it is. New pictures and new tables cannot be added to the Word text yet (you can place InkNote pictures and tables on top of the page), and tables with merged cells should have their columns changed in Word. Old **.doc** files (before Word 2007) are not supported: in Word choose File > Save As > Word Document (.docx) first. Word support is an add-on (File > Add-ons) that loads the first time you open a Word document.

## Links and references

Anything can be linked to: a page, a text box, a few words, a table, a picture, a shape, some handwriting, a page of a PDF, or just a spot on the canvas. Right-click it and choose **Copy link** (or select it and press **Ctrl+Alt+C**; with nothing selected the link is to the page itself). To link to a page from the Navigator, right-click it there and choose **Copy link to this page**.

Paste the link with **Ctrl+V**. Inside text it becomes a reference, a small tag that shows the target's name. If you select some words first, those words become the link and keep their wording. Pasted on the empty page it becomes a small text box holding the reference. To make a shape, picture, table or code box clickable, right-click it and choose **Link this to …**; a small round link button then sits on its corner.

References keep themselves up to date. Right-click one and choose **Show as** to switch between the target's name, its location (the page, and the page number inside a PDF) or both; when the target is renamed or moved the words follow. **My own words…** keeps exactly what you type. To give an item a clear name for its references, right-click it and choose **Name…**.

The fastest way to add a reference while typing is to type **[[** (or **@**) and a few letters: a list offers your pages, named items, the things on the current page, PDF pages (type a number) and bookmarks, and can make a new page with that name. Enter inserts it.

Rest the pointer on a reference to see a small picture of where it leads. Click it to go there: the target is brought into view and flashes. **Alt+Left** (or the Back button that appears at the bottom) returns to where you were, and **Alt+Right** goes forward again.

The **References** pane (View > References, or **Ctrl+Alt+B**) has two lists. *Links to here* shows everything that points at this page or at the item you selected, so you can see where something is used before you change or delete it. *Links on this page* shows where this page's links lead, with broken links at the top: a link is broken when its target was deleted, and such references are struck through in red on the page. Click any row to go to it.

Links you copy also work outside InkNote on this computer: paste one into Word, OneNote or an e-mail and clicking it opens InkNote at that place. When you export pages and import them elsewhere, the links between those pages keep working.

## Opening files from Windows

InkNote adds itself to the **Open with** list for PDF files, Word documents (.docx) and .inknote files, so you can right-click a file in Windows and open it here. **File > Default app** shows these choices as switches and helps you make InkNote the default app for PDF and Word files. Windows only lets you confirm a default yourself: press **Open Windows settings**, click **.pdf** or **.docx** and choose **InkNote** (or right-click a file > Open with > Choose another app > InkNote > Always).

A PDF or Word file opened this way becomes a page in your notebook, and Ctrl+S saves back into that file. If you open a file you already have, InkNote offers to show your existing page with everything you wrote on it instead of bringing the file in a second time. Uninstalling InkNote removes these entries again.

## Add-ons

Equations, code colouring and PDF support are separate add-ons in the `addons` folder. InkNote starts without them and loads each one the first time you use it. **File > Add-ons** shows them and lets you switch off any you never use.

## Typing and blocks

Click anywhere and type. In any text box, type **/** to open the command list: headings, bullet, numbered and to-do lists, quote, callout, divider, table, code box, equation, picture, date and ready-made diagrams. Keep typing to filter, then press Enter.

**Tables.** Drag the lines between cells to resize columns and rows. Drag across cells to select them, then use the Table tab (or right-click) to merge, split, fill, align, add or delete rows and columns, or change the style. Tab moves to the next cell and adds a row at the end.

**Code boxes.** Pick a language or leave it on Auto detect; the code is coloured as you type and Copy puts it on the clipboard.

**Equations.** Press **Alt+=** or use the Equation button, then type math the way you would say it: `x^2 + sqrt(y)/2`, `(a+b)/c`, `sum_(i=1)^n i^2`, `alpha >= 2`, `[1,2;3,4]`. The preview updates as you type and the buttons insert common symbols. **Calculate** works out a sum or solves for one unknown. Click an equation later to edit it.

**Arabic and other right-to-left languages.** Each paragraph reads in the direction of its first letter, so Arabic lines read right to left and sit on the right, while English lines in the same box stay on the left. New text boxes follow the keyboard: while it is set to Arabic, a new box opens to the left of where you click and grows to the left as you type (Settings > New text can fix this to left to right or right to left). If a box starts the wrong way, the first letter you type turns it around. To set a paragraph's direction by hand, use Text pane > Direction, or press Ctrl + right Shift (right to left) or Ctrl + left Shift (left to right), as in Word. Word documents keep each paragraph's direction when saved.

## Handwritten math

Turn on **Auto-solve** on the Draw tab, write a sum ending in `=` (for example `12 + 7 =`) or an equation with one unknown (`2x + 3 = 7`), and pause for a second. A small card shows what was read and the answer; **Insert** writes the answer next to your ink. You can also select any handwriting and press **Solve ink**.

It reads digits, `+ − × ÷ =`, brackets, `x`, `y`, fractions written with a bar, and raised powers. Everyone writes differently, so if a symbol is read wrongly press **Fix reading**, type the right character, and InkNote learns your handwriting from then on.

## Diagrams

Open the **Diagram** tab and click a shape to add it, or start from a ready-made flowchart, ER diagram, sequence diagram or swimlane on the Insert tab. Drag shapes to move them and the white squares to resize. Hover a shape and drag one of the dots to another shape to connect them; the line stays attached when you move either one. Double-click a shape or a line to edit its text.

ER entities take a name on the first line and one field per line after it; start a line with `PK` or `FK` to mark keys, and choose the line ends (one, many, zero or many, and so on) from the **Ends** lists. Swimlanes take a title on the first line and one lane name per line. For sequence diagrams, drag from one lifeline to another to draw a message.

## Moving around

Scroll to move, Ctrl+scroll or pinch to zoom, hold Space and drag to pan. Zoom has no practical limit and ink and diagrams stay sharp at every level. **View > Fit content** brings everything back into view.

Shortcuts: Ctrl+Z / Ctrl+Y undo and redo, Ctrl+A selects everything on the page, Delete removes the selection, Ctrl+D duplicates it, Ctrl+P exports a PDF, Ctrl+F1 hides the toolbar, Ctrl+0 returns to 100%, Esc deselects.

## Comments and Ask Claude beside a selection

Select text, a text box, shapes or ink: a small button appears beside it with **Ask Claude** and a comment icon (or press **Ctrl+Shift+J** for Claude, **Ctrl+Shift+M** for a comment; both work while you type, and both are in the right-click menu of anything selected). A card opens in that same spot. Switch between **Ask Claude** and **Comment** at its top.

What you write becomes a comment thread on the selection, shown as a pin beside it that moves with it. When you ask Claude, it works on the page while you watch, and its reply is posted in the same thread (with the steps it took). Click a pin to read the thread again, reply, ask Claude a follow-up (in a Claude thread just reply; in any other thread start your reply with **@Claude**), resolve it (✓) or delete it. All threads are also listed in Review > Comments. Claude can comment on items too.

## Toolbar as side panes, and the window buttons

By default each toolbar tab (Home, Insert, Draw, Diagram, Review, View, File, and Table while a table is selected) is a pane like the Navigator, tucked away as a tab on the left or right edge, so the middle stays for your page. Hover or click a tab to slide it out, double-click it to pin it open, and drag its title to dock it on any side, stack it with other panes, or float it. View > **Toolbar** switches back to the classic **Ribbon** at the top.

The window's buttons (close, minimize, maximize) are round ones at the top left; View > **Window buttons** puts Windows-style ones at the top right instead. The top bar shows the page name and Search, and the page sits in a rounded card between the side panes.

