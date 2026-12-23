# Show a real product

People who know the product see a wrong colour or an invented row at once, and then trust nothing else in the film.

1. **Read the design** from the code or site: colours, typeface, corner sizes, icons, logo. Write them into `film.json` and `src/shared.js`; never copy them from an earlier film. A colour that is not in the design needs the user's yes.
2. **List the screens** the script needs, and for each the state it is in: which data, which button, what has loaded.
3. **Bring the product to that state** and capture it at twice the size it will have in the film. Take all captures in one run, so names, times and data agree from screen to screen. Change its sample data, never its styling. Names and faces of real customers stay out.
4. **Trace each visible part** of a capture to the code that draws it, and ask when a part shows only in rare cases. A prototype may show a row that the finished product never does.
5. **Rebuild what moves** (a button, a row, a counter, typed text) with `ui.js` on top of the capture, at its exact place. Take the baked-in version out of the capture, so nothing shows twice.
6. **List what is alive** in each capture: clock, counter, cursor, progress. Draw each one moving; a frozen clock tells the viewer it is a picture.
7. **Check** every screen at full size beside the running product, before the look test and again in review. Measure the main colours on the encoded video: a neutral grey still has equal red, green and blue.

## Showing it well

- Follow one person's task from the first tap to the result, with the real words on the buttons.
- Show one part of a screen at a time, large enough to read on a phone. A whole window is for one moment that shows where the part lives.
- A press sinks the button about 3%, then the product answers: loading, done, the next screen. The answer starts from the button.
- Test each claim of the script in the product as it is now. What it cannot do yet is left out, or goes on a list the user gets as "before you publish".
- The logo does something in the story: it opens, carries or closes it.
