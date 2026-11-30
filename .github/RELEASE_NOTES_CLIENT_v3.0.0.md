# Qatu Client v3.0.0

Product and seller ratings, locale/timezone support, and a refined store experience.

## What's New

### Product and Seller Ratings

- View product ratings on the product detail page, with five recent ratings shown initially and the option to expand the list.
- Submit ratings for eligible delivered purchases from order details.
- Browse seller ratings and top-rated products on seller storefronts.
- Restrict rating submission to eligible buyers and prevent duplicate ratings.

### Improved Store Experience

- Store cards are fully clickable and no longer use a "Visit store" overlay.
- Seller storefront product cards reuse the shared catalog component for consistent styling.
- Rating stars use consistent sizing across product cards.

### Technical Improvements

- API requests include locale and timezone context.
- Ratings requests no longer fail due to CORS preflight errors.
- Cart requests now work with timezone context.
- The header background extends across the full page height.

## Verification

- 2,810 unit specs passed.
- The focused visual matrix passed all 24 combinations for product detail, seller store, stores, and cart across light/dark themes and mobile/tablet/desktop viewports.
- `pnpm run build` completed successfully.

## Container Images

The v3.0.0 client tags were published manually for `linux/amd64`. The automatic GitHub multi-architecture workflow failed with `permission_denied: write_package`; no `linux/arm64` client image was published.

```text
ghcr.io/jalau-capstones/qatu-client:v3.0.0
ghcr.io/jalau-capstones/qatu-client:latest
registry.gitlab.com/jala-university1/cohort-5/es.cssd-245.ga.t2.26.m2/sd/group-b/grupo-2/client:v3.0.0
registry.gitlab.com/jala-university1/cohort-5/es.cssd-245.ga.t2.26.m2/sd/group-b/grupo-2/client:latest
```

See [CHANGELOG.md](../CHANGELOG.md) for the complete v3.0.0 summary.
