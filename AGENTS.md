# Chronicle Keeper project rules

- Start the game locally with `npm start`. The game has no installation or build step.
- Use the provided original artwork in place. Treat `assets/` and `art-neon/` as read-only.
- Keep the battle engine independent of browser rendering and audio.
- Check source syntax, artwork requests and the three-round flow before handing off.

## Never List

1. Never smooth or blur battle pixels. Keep the stage at 270 by 480 native pixels.
2. Never strand a living, ready hero or let a lost target freeze battle progress.
3. Never clip controls or require page scrolling at 390 by 844.
4. Never ship console errors, failed artwork requests or broken loading states.
