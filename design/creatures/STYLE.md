# Locals house style v2: vibrant toy low-poly

Decided with the art owner in the `/creatures` rounds (2026-11-28; v2 after the first gallery review). Every creature is checked against these rules from its hero render and sheet, and `creatures:check` enforces the budgets in `style.json`.

**In one line:** cute, characterful versions of everyday objects, built from many simple faceted pieces and painted in vibrant 3-tone colour, with small dot faces.

**Low poly doesn't mean simple.** Detail comes from *shape* (clusters, scallops, layered petals, stacked stone courses, tangles), plus a subtle texture pass for wear and surface interest.

## Rules
1. **Facets and smooth forms:** round parts use 8–16 radial segments (more where a form must read as smooth), and spheres are icospheres at detail 1–2. No smooth shading. **No visible clipping:** shapes never visibly cut through each other with hard seams, poke through surfaces or float. Build continuous forms (lathe profiles, tubes, merged or deformed meshes) and flush, collared joins, rather than piles of overlapping primitives.
2. **Size:** every creature is 45–55 cm tall (about 50 cm). The app never rescales it.
3. **Proportions:** chunky and readable. The object's signature shape is exaggerated, and its silhouette reads in under a second at thumbnail size.
4. **Complexity:** build from many simple pieces (bubble clusters, scalloped edges, layered petals, stone blocks, wire loops) up to the 1,600-triangle budget. Spend triangles on the silhouette and the signature features first.
5. **No sharp points:** tips and corners are blunt or capped.
6. **Limbs come from the object:** plants get leaf arms and leaf or root feet, stone things get block limbs, wires get wire legs. Objects with no natural limb parts (cone, bollard, duck) get stubby boots. Never stick legs. Coney has no arms.
   - **Exception, approved by name:** the Grindylow stands on tentacle legs from its hips and has two long, expressive arms (shoulder and elbow) held out wide, ending in small webbed hands with three blunt fingers. They are longer than other Locals' stubby arms, but chunky and blunt, never stick-thin, and have no claws.
7. **Pose:** upright, or a slight lean of 5–12° for clumsy characters. The face never turns more than 15° away from the camera (+Z).
8. **Eyes:** two small solid ink dots, 5–8% of the height across and often set low on the face, like the egg-bunny references. They're 2.2–3.2× their diameter apart and sit on a flat front area.
   - **Exceptions, approved by name:** Gargle's single big arched window is its one eye. Twinkle's two eyes are two glowing bulbs. Pibbles (the cat) may have pink blush cheeks; no other creature has blush. Grindylow's face is its own: two big glossy round ink eyes (about 16% of its height across), each with two white shine highlights, a small cat-like "w" mouth, and two tiny `aqua-light` cheek freckles.
9. **Mouth:** a small U smile or none, no wider than the eye spacing, and at most one eye-diameter off-centre.
10. **Lopsided, slightly:** a face roll of at most 6°, or an off-centre smile. Both eyes stay the same size.
11. **Painted, hue-shifted shading:** shadows shift hue (towards cool or red-purple) instead of going darker or grey, and highlights shift warm. The `style.json` ramps already do this, so never introduce grey or black shading.
    **Toning:** every main part is toned with `kit.tone`, so top and front facets take `<hue>-light`, sides take `<hue>` and undersides and backs take `<hue>-shade`. Flat single-tone parts are only for tiny details.
12. **Vibrant palette:** only `style.json` colours, which are saturated 3-tone ramps (`orange`, `orange-light`, `orange-shade`, …). At most 4 hues per creature, plus ink and glow. A new hue is added as a full ramp, saturated and warm.
13. **Surface:** matte, with optional small glossy highlight spots (a few facets in `<hue>-light` or `white-light`, like a yolk's shine). No vertex colours. An **ink outline** (a black rim) is never built by modules:
    - **3D (AR):** the GLB's only baked ink is the pipeline's inverted-hull outline (with `style.outline.enabled`), until research shows ViroReact can run the app's post-process (#241).
    - **2D (the map's player and Locals frames, and the card sprites):** frames are captured **smooth** (antialiased, no nearest-neighbour pixels) with **no baked ink**. The app's live post-process (#241) pixelates them to the art-pixel grid and draws the ink from colour and alpha edges, the same pass as the map, so the outline matches it (`design/map/MAP-STYLE.md`).

    It's style only, never colour.
14. **Cartoon texture pass:** every creature gets a light `kit.texture` pass for **decoration, never wear**:
    - soft painterly grain or dots in a lighter or warmer tone of the part's own hue;
    - stylised sparkle highlights in `<hue>-light`;
    - stripes or dots as a motif.

    It should feel clean, cheerful and cartoonised. **Never** dirt, grime, scuffs, stains or rust marks, and never grey, black or dark texture colours. No specks on flowers, petals or faces (they read as a rash).
    **No noise:** no single-pixel spots, speckles, streaks or per-texel grain. Every texture feature is at least **1.2 cm across** (about 6 texels), so textures read as a few larger painted shapes: big soft patches, bold dots, broad stripes, a handful of large sparkles. Fewer, bigger shapes always beat many small ones.
15. **Glow:** something that lights up uses `kit.glow`; nothing else glows.
16. **Grounding:** nothing under the creature. Its feet sit on y = 0, with no pedestal or shadow disc.
17. **Mood:** friendly and cheerful.

## References (described, because the images aren't public)
- **Egg and food bunnies:** smooth round forms, each painted in 2–3 tones (a warm shadow, a light highlight), glossy shine spots on yolks, vibrant orange against cream, and tiny dark dot eyes set low.
- **Flower creatures:**
  - a scalloped dandelion puff;
  - a lupin built from a tower of purple bubbles;
  - a daffodil with a heart-shaped face plate;
  - a red five-petal flower with the face in its centre.

  Green stems split into leaf feet and sprout leaf arms. Colour is saturated, with soft tonal steps inside each petal.
- **Cathedral window wall (Gargle):** a ruined gothic wall with three tall pointed-arch windows with stone tracery, pinnacle spires at the ends, crumbling stepped edges and rubble at the base.
- **Runner GIF (`design/moodboard/`):** rounded chunky proportions and a small dot-eyed face.
- **Blob cat (the art owner's reference for `cat`):** a soft pale-grey bean-shaped body, two small pointed ears with no neck, tiny dot eyes set wide and low, a curved line for a paw, stubby rounded feet, and a crayon-grain edge.

## Do
- Read as the object in under a second.
- Layer the shape: a main mass, signature parts, small accents.
- Keep the face readable at arm's length in AR.

## Don't (anti-references)
- **Creepy or eerie:** a menacing single staring eye, dark tendrils, sharp teeth. Gargle's window-eye must stay friendly: soft glass colour, no glare.
- **Glossy CGI:** smooth subdivision, realistic reflections, movie-style detail.
- **Text or logos:** no lettering or branded marks in textures. Patterns are abstract (specks, grime, grain, dots, stripes).
