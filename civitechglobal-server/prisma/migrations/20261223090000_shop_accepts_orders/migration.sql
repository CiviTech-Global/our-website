-- Each shop is a showcase, or takes orders on the site. Existing shops stay
-- showcases until their owner or the market desk turns ordering on.
ALTER TABLE "businesses" ADD COLUMN "accepts_orders" BOOLEAN NOT NULL DEFAULT false;
