# Image requests for ChatGPT

## How to run this

This needs a Claude Code session running on the PC itself, with the Claude in Chrome
extension connected and ChatGPT signed in. A cloud session cannot reach the browser.

1. Open <https://chatgpt.com> in a new tab and start one new chat. If ChatGPT is not signed
   in, stop and ask. Never sign in for the owner.
2. Send request 1 with `concept/blockout-front.png` attached. Check the result: same layout,
   empty number plate, no text or logos. If it is clearly off, ask for one correction.
3. Do requests 2 to 6 the same way. Request 2 also needs `look-idle.png` attached.
4. Save each image as a PNG in `concept/images/` under the name given, and check that none
   are mixed up.
5. Show all six to the owner. Once approved, commit to `main` and push. No pull request.

Send ChatGPT only these prompts and pictures. Don't buy or upgrade anything, change
settings, or open other chats. If a prompt is refused or an image limit is hit, stop and
say which requests are left.

Common rules: no text, no letters, no numbers, no logos, no watermark.

## 1. `look-idle.png` (square, attach the blockout)

> Use the attached grey 3D blockout as the exact layout: same camera, same parts, same
> positions and sizes. Turn it into finished concept art of a grimdark gothic sci-fi
> scene seen through a round porthole: a floating cybernetic skull drone hovering in front
> of heavy machinery. Aged, stained human bone with fine cracks. Riveted steel cap over one
> side of the head, painted royal ultramarine blue with chipped edges and gold trim. One eye
> is a bulky brass camera lens glowing blue-white, the other socket holds a small blue
> light. Steel ear discs, a thin antenna, black cables hanging from the base of the skull.
> Behind it, a large aged-gold gear like a halo and dark oily steel gears and pistons. Cold
> blue light, deep shadows, thin incense smoke, a few orange embers. A red wax seal with two
> parchment strips on the plate's upper right corner. Leave the number plate an empty dark
> glass screen, and leave the symbol on the steel cap out. Realistic materials, cinematic
> lighting, high contrast, readable at small size. No text, letters, numbers or logos.

## 2. `look-hot.png` (square, attach the blockout and `look-idle.png`)

> Same scene, same camera and same layout as the attached images, now dangerously
> overheated. The gear behind the skull glows red-hot like steel in a forge, and the glow
> fades out towards the outer gears, strongest along the metal edges. The skull is furious:
> jaw open in a scream, both eyes burning bright orange-white, steam blasting sideways from
> its ear discs, hot orange light on the bone. Sparks fly where the gear teeth meet. The
> blue paint and gold trim stay blue and gold. Keep the number plate empty and dark. No
> text, letters, numbers or logos.

## 3. `texture-blue-paint.png` (square)

> Seamless tileable texture, flat front view, even lighting, no shadows. Royal
> ultramarine blue painted armor steel: fine scratches, small chips showing bare grey
> metal, faint oil streaks and dust. No objects, no bolts, no panel lines, no text.

## 4. `texture-dark-steel.png` (square)

> Seamless tileable texture, flat front view, even lighting, no shadows. Dark cast steel
> from an old machine: pitted surface, brushed wear, dried oil stains, a little rust. No
> objects, no bolts, no panel lines, no text.

## 5. `texture-aged-gold.png` (square)

> Seamless tileable texture, flat front view, even lighting, no shadows. Aged gold-plated
> brass: soft polish on the high spots, dark brown grime in the scratches and pits. No
> objects, no engraving, no text.

## 6. `texture-old-bone.png` (square)

> Seamless tileable texture, flat front view, even lighting, no shadows. Very old human
> bone: warm ivory, brown stains, hairline cracks, tiny pores, a matte finish. No objects,
> no shapes, no text.
