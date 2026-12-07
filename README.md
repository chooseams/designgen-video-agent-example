# DesignGen video agent example

A small agent that turns a new product in your store into a short product video and a draft social post, using the [DesignGen video API](https://www.trydesigngen.com/developers/docs/video-quickstart).

It runs in **test mode by default**: with a test key, every video is simulated, spends 0 credits and downloads a marked sample. When you switch to a live key, it shows the quote before anything is charged and refuses anything above `MAX_CREDITS`. It never publishes: the result is a draft for a person to review and post from DesignGen social publishing.

## What it does

1. Reads a product (a JSON file, or your store's "new product" webhook body).
2. Gets a free quote for the `product_ad` recipe: a short 9:16 ad from one product image.
3. Creates the video at exactly that quote and waits for it.
4. Saves `out/<product id>/video.mp4` and `out/<product id>/draft-post.json` (caption, media, credits charged).

## Run it

You need Node 22 or newer (it runs TypeScript directly; no install step).

1. Create a test key: in DesignGen, open **Developers → API keys**, choose **Test key** and copy it. Test keys start with `dgt1_`.
2. Copy `.env.example` to `.env` and paste the key, or export it:

   ```sh
   export DESIGNGEN_API_KEY=dgt1_...
   ```

3. Run the agent on the example product:

   ```sh
   npm start -- examples/new-product.json
   ```

You'll see the quote, the video moving from pending to completed in about 12 seconds, and the saved files. In test mode the charge is 0.

## Going live

- Use a live key with only the `videos:read` and `videos:create` scopes and a daily credit cap.
- Use a product image you own (a DesignGen file or an asset uploaded through `/v1/assets/uploads`).
- Set `MAX_CREDITS` to the most one video may cost (default 120).

## Wire it to your store

Call `run()` from your store's webhook handler with the new product's id, title, image URL, product URL and price. The `Idempotency-Key` is derived from the product id, so a retried webhook returns the same video instead of making a second one.

## Learn more

- Five-minute quickstart: https://www.trydesigngen.com/developers/docs/video-quickstart
- Recipes, voices and models: https://www.trydesigngen.com/models/video
- Video pricing: https://www.trydesigngen.com/pricing/video

## License

MIT. See [LICENSE](LICENSE).
