# Deploy Your Startup brand

Edit `palette.json` here. Gold (#FFCE74) comes from the LinkedIn banner inspired
by the approval station. Blue keeps the previous mark and action colors.
Use charcoal behind the mark, light text on dark surfaces and dark text on gold.
Keep status colors independent, including the waiting lamp (#FFCB6F).
The reusable Factory template does not set the identity of new startups.

From `frontend/`, run `npm ci` and `npm run brand` after changing the default.
Commit the generated files in public/. Copy public/brand.css to the Factory Hub
as static/palette.css and release it through its normal PR and CLI pin.
Use public/avatar.png for the LinkedIn company page and GitHub organization.
Both services store uploaded images, so upload again after each brand change.
The banner is a separate image.

To preview, set `data-brand="blue"` or `data-brand="gold"` on the html element.
This switches CSS only. To export all files in one variant temporarily, run
`npm run brand -- blue` or `npm run brand -- gold`. Run `npm run brand` to restore
the configured default. SVG templates preserve the original artwork.
