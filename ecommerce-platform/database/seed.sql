INSERT INTO categories (parent_id, name, slug, description, image_url, is_active, sort_order)
VALUES
  (NULL, 'Electronics', 'electronics', 'Phones, computers, and electronic accessories.', NULL, TRUE, 1),
  (NULL, 'Fashion', 'fashion', 'Clothing and accessories for every style.', NULL, TRUE, 2),
  (NULL, 'Home & Living', 'home-living', 'Products for a comfortable and stylish home.', NULL, TRUE, 3),
  (NULL, 'Sports & Outdoors', 'sports-outdoors', 'Equipment for fitness and outdoor activities.', NULL, TRUE, 4),
  (NULL, 'Beauty & Personal Care', 'beauty-personal-care', 'Daily beauty and personal care essentials.', NULL, TRUE, 5),
  (NULL, 'Books & Stationery', 'books-stationery', 'Books, office supplies, and stationery.', NULL, TRUE, 6)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description),
  image_url = VALUES(image_url),
  is_active = VALUES(is_active),
  sort_order = VALUES(sort_order);

INSERT INTO categories (parent_id, name, slug, description, image_url, is_active, sort_order)
SELECT id, 'Mobile Phones', 'mobile-phones', 'Smartphones and mobile devices.', NULL, TRUE, 1
FROM categories WHERE slug = 'electronics'
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  parent_id = VALUES(parent_id),
  description = VALUES(description),
  is_active = VALUES(is_active),
  sort_order = VALUES(sort_order);

INSERT INTO categories (parent_id, name, slug, description, image_url, is_active, sort_order)
SELECT id, 'Mens Fashion', 'mens-fashion', 'Clothing and accessories for men.', NULL, TRUE, 1
FROM categories WHERE slug = 'fashion'
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  parent_id = VALUES(parent_id),
  description = VALUES(description),
  is_active = VALUES(is_active),
  sort_order = VALUES(sort_order);

INSERT INTO products (category_id, name, slug, sku, description, price, compare_at_price, stock_quantity, is_active, is_featured)
VALUES
  ((SELECT id FROM categories WHERE slug='electronics'), 'Wireless Noise-Canceling Headphones', 'wireless-noise-canceling-headphones', 'ELEC-001', 'Over-ear wireless headphones with active noise cancellation.', 18999.00, 21999.00, 42, TRUE, TRUE),
  ((SELECT id FROM categories WHERE slug='electronics'), 'Portable Bluetooth Speaker', 'portable-bluetooth-speaker', 'ELEC-002', 'Compact rechargeable speaker with clear room-filling sound.', 6499.00, 7999.00, 55, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='mobile-phones'), 'Apex 5G Smartphone', 'apex-5g-smartphone', 'ELEC-003', '5G smartphone with a vivid display and long battery life.', 89999.00, 94999.00, 18, TRUE, TRUE),
  ((SELECT id FROM categories WHERE slug='electronics'), 'Smart Fitness Watch', 'smart-fitness-watch', 'ELEC-004', 'Fitness watch with heart-rate and sleep tracking.', 12999.00, 14999.00, 36, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='electronics'), 'Mechanical Keyboard', 'mechanical-keyboard', 'ELEC-005', 'Tactile mechanical keyboard with customizable backlighting.', 8499.00, NULL, 28, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='electronics'), '1080p Wireless Webcam', '1080p-wireless-webcam', 'ELEC-006', 'Wide-angle webcam for meetings and remote learning.', 7399.00, 8999.00, 0, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='electronics'), 'USB-C Laptop Dock', 'usb-c-laptop-dock', 'ELEC-007', 'Multiport dock for displays, storage, and peripherals.', 15999.00, NULL, 21, TRUE, TRUE),
  ((SELECT id FROM categories WHERE slug='electronics'), 'Wireless Gaming Mouse', 'wireless-gaming-mouse', 'ELEC-008', 'Low-latency ergonomic gaming mouse.', 5999.00, 6999.00, 48, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='fashion'), 'Classic Cotton Kurta', 'classic-cotton-kurta', 'FASH-001', 'Comfortable cotton kurta for casual and formal occasions.', 3499.00, 4299.00, 64, TRUE, TRUE),
  ((SELECT id FROM categories WHERE slug='mens-fashion'), 'Slim Fit Denim Jeans', 'slim-fit-denim-jeans', 'FASH-002', 'Stretch denim jeans with a modern slim fit.', 4999.00, 5999.00, 46, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='fashion'), 'Lightweight Sneakers', 'lightweight-sneakers', 'FASH-003', 'Breathable everyday sneakers with cushioned soles.', 6999.00, 8499.00, 38, TRUE, TRUE),
  ((SELECT id FROM categories WHERE slug='fashion'), 'Leather Crossbody Bag', 'leather-crossbody-bag', 'FASH-004', 'Compact genuine-leather bag with adjustable strap.', 7999.00, NULL, 20, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='fashion'), 'Classic Analog Watch', 'classic-analog-watch', 'FASH-005', 'Minimal analog watch with a stainless-steel case.', 10999.00, 12999.00, 25, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='fashion'), 'Unisex Sunglasses', 'unisex-sunglasses', 'FASH-006', 'Polarized sunglasses with UV400 protection.', 2999.00, 3999.00, 80, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='home-living'), 'Stoneware Dinner Set', 'stoneware-dinner-set', 'HOME-001', 'Six-person stoneware dinner set in a neutral glaze.', 12499.00, 14999.00, 16, TRUE, TRUE),
  ((SELECT id FROM categories WHERE slug='home-living'), 'Cotton Bed Sheet Set', 'cotton-bed-sheet-set', 'HOME-002', 'Soft breathable cotton bed linen set.', 5999.00, 7499.00, 34, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='home-living'), 'Ceramic Table Lamp', 'ceramic-table-lamp', 'HOME-003', 'Textured ceramic lamp with a warm fabric shade.', 8999.00, NULL, 22, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='home-living'), 'Bamboo Storage Basket', 'bamboo-storage-basket', 'HOME-004', 'Handwoven bamboo basket for household storage.', 2499.00, 2999.00, 50, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='home-living'), 'Pour-Over Coffee Maker', 'pour-over-coffee-maker', 'HOME-005', 'Reusable glass pour-over brewer for rich coffee.', 3499.00, NULL, 31, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='home-living'), 'Memory Foam Cushion', 'memory-foam-cushion', 'HOME-006', 'Supportive decorative cushion with memory foam filling.', 3999.00, 4499.00, 44, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='sports-outdoors'), 'Adjustable Dumbbell Set', 'adjustable-dumbbell-set', 'SPORT-001', 'Adjustable dumbbells for home strength training.', 17999.00, 20999.00, 12, TRUE, TRUE),
  ((SELECT id FROM categories WHERE slug='sports-outdoors'), 'Yoga Mat Pro', 'yoga-mat-pro', 'SPORT-002', 'Extra-thick non-slip mat for yoga and exercise.', 4499.00, 5499.00, 52, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='sports-outdoors'), 'Insulated Water Bottle', 'insulated-water-bottle', 'SPORT-003', 'Double-wall bottle that keeps drinks cold for hours.', 2499.00, NULL, 75, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='sports-outdoors'), 'Trail Running Shoes', 'trail-running-shoes', 'SPORT-004', 'Grippy running shoes for mixed outdoor terrain.', 11999.00, 13999.00, 27, TRUE, TRUE),
  ((SELECT id FROM categories WHERE slug='sports-outdoors'), 'Camping Lantern', 'camping-lantern', 'SPORT-005', 'Rechargeable lantern with adjustable brightness.', 5499.00, 6499.00, 19, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='sports-outdoors'), 'Resistance Band Set', 'resistance-band-set', 'SPORT-006', 'Five resistance bands with a carry pouch.', 1999.00, NULL, 68, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='beauty-personal-care'), 'Vitamin C Face Serum', 'vitamin-c-face-serum', 'BEAUTY-001', 'Brightening serum with vitamin C and hyaluronic acid.', 3299.00, 3999.00, 57, TRUE, TRUE),
  ((SELECT id FROM categories WHERE slug='beauty-personal-care'), 'Hydrating Face Moisturizer', 'hydrating-face-moisturizer', 'BEAUTY-002', 'Daily lightweight moisturizer for dry and normal skin.', 2799.00, NULL, 49, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='beauty-personal-care'), 'Electric Facial Cleansing Brush', 'electric-facial-cleansing-brush', 'BEAUTY-003', 'Water-resistant cleansing brush with soft silicone bristles.', 7499.00, 8999.00, 23, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='beauty-personal-care'), 'Natural Soap Gift Set', 'natural-soap-gift-set', 'BEAUTY-004', 'A set of three handcrafted natural soap bars.', 2199.00, NULL, 60, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='beauty-personal-care'), 'Professional Hair Dryer', 'professional-hair-dryer', 'BEAUTY-005', 'Compact fast-drying hair dryer with heat control.', 9999.00, 11999.00, 14, TRUE, TRUE),
  ((SELECT id FROM categories WHERE slug='beauty-personal-care'), 'Scented Bath Salts', 'scented-bath-salts', 'BEAUTY-006', 'Mineral bath salts with calming lavender scent.', 1799.00, NULL, 73, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='books-stationery'), 'Modern Pakistan Travel Guide', 'modern-pakistan-travel-guide', 'BOOK-001', 'A practical guide to destinations, food, and culture.', 2499.00, 2999.00, 33, TRUE, TRUE),
  ((SELECT id FROM categories WHERE slug='books-stationery'), 'Hardcover Journal', 'hardcover-journal', 'BOOK-002', 'Lay-flat journal with ruled acid-free pages.', 1499.00, NULL, 65, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='books-stationery'), 'Mechanical Pencil Set', 'mechanical-pencil-set', 'BOOK-003', 'Set of precision pencils with refill leads.', 999.00, NULL, 90, TRUE, FALSE),
  ((SELECT id FROM categories WHERE slug='books-stationery'), 'Premium Desk Organizer', 'premium-desk-organizer', 'BOOK-004', 'Wood-finish organizer for stationery and devices.', 3999.00, 4999.00, 26, TRUE, FALSE)
ON DUPLICATE KEY UPDATE
  category_id = VALUES(category_id),
  name = VALUES(name),
  description = VALUES(description),
  price = VALUES(price),
  compare_at_price = VALUES(compare_at_price),
  stock_quantity = VALUES(stock_quantity),
  is_active = VALUES(is_active),
  is_featured = VALUES(is_featured);

INSERT INTO product_images (product_id, image_url, alt_text, is_primary, sort_order)
SELECT p.id, CONCAT('/assets/images/products/', p.slug, '.svg'), p.name, TRUE, 1
FROM products p
WHERE NOT EXISTS (
  SELECT 1 FROM product_images pi
  WHERE pi.product_id = p.id AND pi.image_url = CONCAT('/assets/images/products/', p.slug, '.svg')
);
