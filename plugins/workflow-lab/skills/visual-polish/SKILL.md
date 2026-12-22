---
name: visual-polish
description: Improves how a web page or interface looks by rendering it and fixing what the screenshots show. Use when building, styling, or redesigning UI, or when a layout looks off. Not for charts.
license: Apache-2.0
---

# Visual polish

Judge the rendered page, not the code. The user's request and the project's own instructions come first wherever they differ from this skill.

## 1. Settle the style

- Look for what the project already uses: design tokens, CSS variables, a theme file, shared components, and neighbouring pages. Reuse those values instead of adding new ones.
- On an existing page, change only what the request covers. Mention other problems instead of fixing them.
- If there is no style yet, choose one that suits the subject and the people who will use it. Define it once, as a few variables: text and background colours, one accent, a type scale, and a spacing scale.
- Test that choice: if the page would look the same for a different product after swapping the words, rework its most prominent element.

## 2. Render it

Take screenshots at a phone width (about 360 pixels) and a desktop width (about 1280). Use the first option that is available:

1. The project's own setup, such as Playwright or Storybook
2. A browser tool in this session
3. An installed Chrome, Chromium, or Edge. Read [rendering.md](rendering.md) first, because a narrow window gives a misleading screenshot

Don't install a browser or a package for this. Save screenshots in a temporary folder outside the project.

Use realistic content, including one very long name or title. Also render the states the page has, such as empty, loading, error, keyboard focus, and dark theme.

## 3. Look before editing

Open every screenshot and list what is wrong, worst first:

1. **Broken:** sideways scrolling, cut-off or overlapping text, missing images or fonts
2. **Hard to read:** low contrast, tiny text, or lines longer than about 80 characters. Calculate contrast from the colour values instead of judging by eye. Normal text needs 4.5:1. Large text and controls need 3:1
3. **Unclear:** the most important thing doesn't stand out first, several buttons compete, or related items aren't grouped
4. **Uneven:** edges almost line up, spacing varies for no reason, or there are too many text sizes and colours
5. **Incomplete:** no visible keyboard focus, meaning shown by colour alone, or small touch targets

## 4. Fix and compare

Start at the top of the list. Change a shared value rather than adding a one-off exception.

Render the same sizes and states again and compare them with the earlier screenshots, because a fix at one width often breaks another. Stop after two rounds, or sooner if the first three groups are clear.

## 5. Report

Say briefly:

- what looked wrong and what changed
- which sizes and states were rendered, and where the final screenshots are
- what is left, or wasn't checked

If nothing could be rendered, review the code against the same list and say clearly that the result hasn't been seen. Don't describe its appearance as fact.
