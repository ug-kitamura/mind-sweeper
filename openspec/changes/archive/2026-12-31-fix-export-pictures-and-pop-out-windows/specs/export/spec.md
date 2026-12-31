## MODIFIED Requirements

### Requirement: Things that cannot be rendered
Fonts that the theme loads from outside MUST NOT be embedded in the picture (text in such a font may be rendered in a similar font). The fonts that formulas are drawn with MUST be embedded, because a formula in another font is not only different but cut: a formula MUST look as on the map, with no part missing. Nothing MUST be asked of an outside address for this. A video or a gif of the vault MUST appear with the frame that its thumbnail shows, also when it is shown for the first time. Videos and canvases from another origin whose content cannot be read MUST be left out of the picture, and the rest MUST be exported. When the export fails because an image or video cannot be rendered, it MUST be tried once more without the thumbnails. If the picture still cannot be made, a failure message MUST be shown and no file MUST be created (`Export messages`).

#### Scenario: A thumbnail that cannot be rendered
- **WHEN** a map with a thumbnail of an image that cannot be rendered is exported as PNG
- **THEN** a picture without the thumbnail is saved and the other nodes are in it

#### Scenario: A formula
- **WHEN** a map with the bullet `$E = mc^2$` is exported as PNG
- **THEN** the formula in the picture has the same letters at the same places as on the map, and its lower part is not cut

#### Scenario: A video of the vault
- **WHEN** a map with `![[clip.mp4]]` and `![[anim.gif]]` is exported right after it was opened
- **THEN** both thumbnails in the picture show the frame they show on the map, with the ▶
