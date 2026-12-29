# Conflict Atlas

An interactive, animated map of conflicts through time. The current prototype covers the Lebanese Civil War, 1975 to 1990.

## Start in Claude Code
1. Unzip, open a terminal in this folder, then run `git init && git add -A && git commit -m "Import prototype"`
2. Run `npm install && npx playwright install chromium`, then `npm test`
3. Run `claude`, then install the plugins, one at a time:
   - `/plugin install superpowers@claude-plugins-official`
   - `/plugin install context7@claude-plugins-official`
4. Restart Claude Code and paste the prompt in `docs/FIRST_PROMPT.md`

To see the map: `npm run dev`, then open http://localhost:8080

## Before making this public
Sources were gathered for personal use. Check the licence of each one first, especially the 1976, 1983 and 1990 reference maps from Wikimedia Commons. See the source list in `docs/HANDOFF.md`.
