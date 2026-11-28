# Locals house style: soft toy low-poly

Decided with the art owner in the `/creatures` rounds (2026-11-28). Every creature is checked against these rules from its hero render and sheet, and `creatures:check` enforces the budgets in `style.json`.

**In one line:** chunky, cheerful toy versions of everyday objects, built from matte flat-coloured facets, with a simple drawn-on face and stubby boots.

## Rules
1. **Facets:** every round part uses 8 radial segments, and spheres are icospheres at detail 1. No smooth shading; the facets are part of the look.
2. **Size:** every creature is 45–55 cm tall (about 50 cm). The app never rescales it.
3. **Proportions:** chunky. An upright object's height is 1.4–1.8× its base width (Coney: about 1.6×).
4. **No sharp points:** tips and corners are blunt or capped. A cone's tip is at least 15% of its base radius.
5. **Object-first:** the creature *is* the object, with a face and legs. No arms unless the brief asks for them.
6. **Legs:** stubby boot legs. A leg is at most 15% of the total height, and a boot is at least 1.5× as wide as its leg. Never stick legs.
7. **Pose:** upright, or a slight lean of 5–12° for clumsy characters. The face never turns more than 15° away from the camera (+Z).
8. **Eyes:** two solid ink dots, each 6–8% of the creature's height across. They're spaced 2.2–3.2× their diameter apart, and both sit on the front flat facet; narrow fronts like Coney's use the low end of that range.
9. **Mouth:** a small U smile, no wider than the eye spacing, set at most one eye-diameter off-centre.
10. **Lopsided, slightly:** lopsidedness comes from rolling the face at most 6°, or nudging the smile off-centre. Both eyes stay the same size.
11. **Face placement:** on the highest-contrast flat area facing +Z, fully visible in the 3/4 hero render. Coney's goes on a widened lower cream band.
12. **Palette:** only `style.json` colours. At most 4 colours per creature, plus ink for the face. A new palette colour must sit in the same soft-toy register: warm and slightly desaturated.
13. **Surface:** matte and chalky (roughness 1, metalness 0). No textures, vertex colours, outline or blush.
14. **Toy-simple detail:** no text, scuffs, reflective strips, bevels or decals. A feature too small to see at arm's length doesn't get built.
15. **Grounding:** nothing under the creature. Its feet sit on y = 0, with no pedestal or shadow disc.
16. **Mood:** friendly and cheerful.

## Do
- Read as the object in under a second, even at thumbnail size.
- Exaggerate the object's signature shapes (a cone's bands, a duck's bill), and simplify everything else.
- Keep the face big and high-contrast enough to read at arm's length in AR.

## Don't (anti-references)
- **Creepy or eerie:** a single staring eye, dark inky tendrils, sharp teeth, a menacing slump. The mood of `traffic-cone1.png` is the example; only its clumsy lean is kept.
- **Glossy CGI:** shiny highlights, smooth subdivision, or "animated movie" detail instead of matte toy facets.
