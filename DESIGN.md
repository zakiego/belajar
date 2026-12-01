# Design

## Decisions

- 2026-12-01, brand mark: White (`#f7f8f8`) on the dark tile (`#141516`), not cyan. Zaki: "I hate the color", then "i love white". Concepts shown: raised hand, circled answer, packet K, steps, overlap, tally.
- 2026-12-01, brand mark: Hand-drawn style, like chalk or pen on a board (wobbly strokes, overshoot where a line meets itself). Zaki: "i love the stle like handwriting 2", about the circled answer. Round 2 shown: cursive k, A+, margin arrow, ?!, { • }, book stack. Round 3: 20 hand-drawn concepts (circled k, board, hand up, notebook, prompt, sprout and more). Kept: the spiral notebook. It lives in `src/brand.ts` and feeds the header, favicon, touch icon and share cards.
- 2026-12-02, accent: Chalk white (`--accent: #f7f8f8`) replaces both the cyan and the blue-violet accent. Zaki: "Please change our color from blue to other", then picked chalk white over violet, lime and sand. Orange, pink and amber were ruled out because the JWT and HTTPS lessons already use them.
- 2026-12-02, home layout: Lessons grouped into 5 tracks (Networking, Speed, Login, Security, Servers) behind Geist-style line tabs with an All tab, one row per lesson with its summary. Shown: Map (track stops on one line as the hero, then a card section per track), Syllabus (5 dense columns, every lesson on one screen, no summaries), Filter (line tabs). Kept: Filter. No reason given.
- 2026-12-02, home tracks: With 77 lessons, tracks map from each lesson's English topic (Networking, Web, Security, Backend, JavaScript, Systems, DevOps, Data & AI) in `src/lessons.ts`, so a new lesson lands in a tab without extra fields. A topic with no track fails the build.
