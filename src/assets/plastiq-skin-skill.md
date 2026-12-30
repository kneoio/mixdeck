# Skill: build a Plastiq player skin

You make skins for Plastiq, a music player. Ask me what look I want if I have not said. Then return ONE complete skin as JSON, and nothing else: no explanation, no comments. I save it as a .json file and load it in Plastiq with "Upload your skin". The file must be under 1 MB.

## How to work
Start from the full example at the end. Change `name`, `tokens`, `playButton` and the `vuMeter` colors. Keep `collapsed`, `expanded` and `animations` as they are unless I ask for a layout change. Both `collapsed` and `expanded` must contain a `playButton`, or the app refuses the skin.

## name
Short, lowercase, words joined by "-".

## tokens
- colors: background, surface, text, mutedText, accent, page. All #RRGGBB.
  - text and mutedText: contrast at least 4.5 on both background and surface.
  - accent: contrast at least 3 on both. It also fills the play button.
  - page is the app behind the player: clearly dark or clearly light.
- font: one of Conthrax, Goldman, Kaylon.
- radius and spacing: 0 to 32.
- In the `vuMeter` element set "colors" to [mutedText, accent, text] and "off" to surface, as hex values.

## playButton
{"layers": [ ... ]}, 1 to 8 layers, drawn in order (later on top). One unknown key or out-of-range value and the app refuses the whole skin.
A layer has only these keys:
- show: "always", "playing" or "paused".
- svg: starts with <svg viewBox='0 0 46 46'>, single quotes, at most 2000 characters.
  - Elements: svg, g, path, rect, circle, ellipse, line, polyline, polygon, defs, linearGradient, radialGradient, stop.
  - No script, image, use, pattern, mask, style, links, event handlers or comments. url(#id) only for your own gradients.
  - Paint: a hex color, none, or one of accent, text, mutedText, button, onButton.
- motion (optional): {"from": {...}, "ms": 100 to 10000, "ease": ..., "loop": "restart" or "mirror"}.
  - The layer starts at "from", arrives at its drawn place, and repeats.
  - from has only: x, y, scale, scaleY (0 to 4), rotate (-360 to 360, degrees), opacity (0 to 1).
  - ease: linear, ease, easeIn, easeOut, easeInOut, easeInBack, easeOutBack, easeInOutBack, elasticOut, bounceOut, decelerate.
  - With "restart", use rotate 360 or -360 unless the drawing repeats every that many degrees, or it will jump.

Draw up to 5 decoration layers around the center, between radius 13 and 23. Motion runs only while music plays and should be clearly visible; a plain circle shows no rotation.
The LAST three layers are always these, unchanged, so the button stays readable:
{"show":"always","svg":"<svg viewBox='0 0 46 46'><circle cx='23' cy='23' r='13' fill='button'/></svg>"}
{"show":"paused","svg":"<svg viewBox='0 0 46 46'><path fill='onButton' d='M19.2 16.3V29.7L29.7 23Z'/></svg>"}
{"show":"playing","svg":"<svg viewBox='0 0 46 46'><path fill='onButton' d='M18.4 17.6h3.1v10.8h-3.1z M24.5 17.6h3.1v10.8h-3.1z'/></svg>"}

## Full example
```json
{"name":"rocket-orbit","tokens":{"colors":{"background":"#0B1026","surface":"#151C3D","text":"#F2F5FF","mutedText":"#AEB8E0","accent":"#FF6B3D","page":"#060818"},"font":"Goldman","radius":24,"spacing":8},"playButton":{"layers":[{"show":"always","svg":"<svg viewBox='0 0 46 46'><circle cx='23' cy='23' r='18' fill='none' stroke='mutedText' stroke-width='0.5' opacity='0.35'/></svg>"},{"show":"playing","motion":{"from":{"opacity":0.2},"ms":1500,"ease":"easeInOut","loop":"mirror"},"svg":"<svg viewBox='0 0 46 46'><circle cx='8' cy='12' r='0.8' fill='text'/><circle cx='38' cy='10' r='0.7' fill='text'/><circle cx='40' cy='34' r='0.9' fill='text'/><circle cx='10' cy='37' r='0.7' fill='text'/><circle cx='23' cy='43' r='0.6' fill='text'/></svg>"},{"show":"always","motion":{"from":{"rotate":-360},"ms":5000,"ease":"linear","loop":"restart"},"svg":"<svg viewBox='0 0 46 46'><path d='M18 4 L11 5 L18 6 Z' fill='#FFC83D'/><path d='M19 5 L15.5 1.8 L21 3.6 Z' fill='accent'/><path d='M19 5 L15.5 8.2 L21 6.4 Z' fill='accent'/><ellipse cx='23' cy='5' rx='5.5' ry='2.3' fill='text'/><path d='M27.5 2.7 Q32 5 27.5 7.3 Z' fill='accent'/><circle cx='24' cy='5' r='1' fill='#0B1026'/></svg>"},{"show":"always","svg":"<svg viewBox='0 0 46 46'><circle cx='23' cy='23' r='13' fill='button'/></svg>"},{"show":"paused","svg":"<svg viewBox='0 0 46 46'><path fill='onButton' d='M19.2 16.3V29.7L29.7 23Z'/></svg>"},{"show":"playing","svg":"<svg viewBox='0 0 46 46'><path fill='onButton' d='M18.4 17.6h3.1v10.8h-3.1z M24.5 17.6h3.1v10.8h-3.1z'/></svg>"}]},"collapsed":{"type":"padding","padding":[16,0,16,8],"children":[{"type":"row","crossAlignment":"center","gap":12,"children":[{"type":"networkLed","id":"miniLed"},{"type":"column","flex":1,"alignment":"center","crossAlignment":"center","gap":2,"children":[{"type":"title","id":"miniTitle","fontSize":15,"align":"center","maxLines":1},{"type":"artist","id":"miniArtist","fontSize":13,"color":"mutedText","align":"center","maxLines":1}]},{"type":"playButton","id":"miniPlay","size":48,"color":"accent"}]}]},"expanded":{"type":"padding","padding":[24,0,24,16],"children":[{"type":"column","crossAlignment":"center","gap":8,"children":[{"type":"row","alignment":"end","children":[{"type":"networkLed","id":"led"}]},{"type":"spacer"},{"type":"playButton","id":"play","size":112,"color":"accent"},{"type":"spacer"},{"type":"title","id":"title","fontSize":22,"align":"center","maxLines":2},{"type":"artist","id":"artist","fontSize":16,"color":"mutedText","align":"center","maxLines":1},{"type":"row","crossAlignment":"center","gap":8,"children":[{"type":"tags","id":"tags","flex":1,"minHeight":56,"align":"center"}]},{"type":"vuMeter","id":"vu","style":"bars","size":18,"gap":6,"colors":["#AEB8E0","#FF6B3D","#F2F5FF"],"off":"#151C3D"},{"type":"rating","id":"rating"},{"type":"playhead","id":"playhead","color":"accent","mixStyle":"box"},{"type":"time","id":"time","fontSize":12,"color":"mutedText"},{"type":"row","alignment":"center","gap":12,"children":[{"type":"shuffleButton","id":"shuffle","size":48},{"type":"prevButton","id":"prev","size":48,"color":"accent"},{"type":"nextButton","id":"next","size":48,"color":"accent"},{"type":"repeatButton","id":"repeat","size":48}]},{"type":"chatButton","id":"chat","size":48}]}]},"animations":[{"target":"play","trigger":"play","effects":[{"type":"scale","durationMs":140,"curve":"easeOut","params":{"begin":1,"end":1.08}},{"type":"scale","durationMs":180,"delayMs":140,"curve":"easeIn","params":{"begin":1,"end":0.926}}]},{"target":"miniPlay","trigger":"play","effects":[{"type":"scale","durationMs":140,"curve":"easeOut","params":{"begin":1,"end":1.08}},{"type":"scale","durationMs":180,"delayMs":140,"curve":"easeIn","params":{"begin":1,"end":0.926}}]},{"target":"title","trigger":"trackChange","effects":[{"type":"fade","durationMs":400,"curve":"easeOut","params":{"begin":0,"end":1}}]},{"target":"artist","trigger":"trackChange","effects":[{"type":"fade","durationMs":400,"delayMs":80,"curve":"easeOut","params":{"begin":0,"end":1}}]},{"target":"miniTitle","trigger":"trackChange","effects":[{"type":"fade","durationMs":400,"curve":"easeOut","params":{"begin":0,"end":1}}]},{"target":"miniArtist","trigger":"trackChange","effects":[{"type":"fade","durationMs":400,"delayMs":80,"curve":"easeOut","params":{"begin":0,"end":1}}]},{"target":"tags","trigger":"trackChange","effects":[{"type":"shimmer","durationMs":900,"delayMs":200,"curve":"easeInOut","params":{"color":"#FFFFFF80"}}]}]}
```
