import sql from './db';
import { formatImageUrl } from './productsService';

/**
 * Admin Service (Neon Postgres Implementation)
 */

let schemaChecked = false;
async function ensureSchema() {
    if (schemaChecked) return;
    try {
        await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS sku TEXT`;
        await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS subcategory TEXT`;
        await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS stock_quantity INTEGER DEFAULT 5`;
        await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE`;
        await sql`
            CREATE TABLE IF NOT EXISTS homepage_settings (
                id TEXT PRIMARY KEY,
                settings JSONB NOT NULL,
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            )
        `;
        schemaChecked = true;
    } catch (e) {
        // Table columns verified
    }
}

export async function adminGetProducts() {
    try {
        await ensureSchema();
        const rows = await sql`SELECT * FROM products ORDER BY created_at DESC`;
        return rows.map(r => {
            const detailsObj = typeof r.details === 'string' ? JSON.parse(r.details) : (r.details || {});
            return {
                ...r,
                is_featured: r.is_featured === true,
                image_url: formatImageUrl(r.image_url),
                sku: r.sku || detailsObj.sku || `SMN-${(r.category || 'GEN').substring(0, 3).toUpperCase()}-${String(r.id).padStart(4, '0')}`,
                subcategory: r.subcategory || detailsObj.subcategory || '',
                in_stock: r.in_stock !== false,
                details: detailsObj
            };
        });
    } catch (err) {
        console.error('Error fetching admin products:', err);
        return [];
    }
}

export async function adminCreateProduct(p) {
    try {
        await ensureSchema();
        const skuVal = (p.sku && p.sku.trim()) || `SMN-${(p.category || 'GEN').substring(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`;
        const subcatVal = (p.subcategory && p.subcategory.trim()) || '';
        const inStockVal = p.in_stock !== false;
        const stockQty = inStockVal ? 9999 : 0;
        const detailsWithSku = {
            ...(p.details || {}),
            sku: skuVal,
            subcategory: subcatVal
        };

        const [prod] = await sql`
            INSERT INTO products (
                name, sku, price, original_price, category, subcategory, brand, 
                description, image_url, badge, in_stock, stock_quantity,
                rating, review_count, colors, details
            ) VALUES (
                ${p.name}, ${skuVal}, ${p.price}, ${p.original_price || 0}, ${p.category}, ${subcatVal}, ${p.brand || ''},
                ${p.description || ''}, ${p.image_url}, ${p.badge || ''}, ${inStockVal}, ${stockQty},
                ${p.rating || 0}, ${p.review_count || 0}, ${JSON.stringify(p.colors)}, ${JSON.stringify(detailsWithSku)}
            ) RETURNING *
        `;
        return { success: true, data: prod };
    } catch (err) {
        console.error('Error creating admin product:', err);
        throw err;
    }
}

export async function adminUpdateProduct(id, p) {
    try {
        await ensureSchema();
        const skuVal = (p.sku && p.sku.trim()) || `SMN-${(p.category || 'GEN').substring(0, 3).toUpperCase()}-${String(id).padStart(4, '0')}`;
        const subcatVal = (p.subcategory && p.subcategory.trim()) || '';
        const inStockVal = p.in_stock !== false;
        const stockQty = inStockVal ? 9999 : 0;
        const detailsWithSku = {
            ...(p.details || {}),
            sku: skuVal,
            subcategory: subcatVal
        };

        const [prod] = await sql`
            UPDATE products SET
                name = ${p.name}, sku = ${skuVal}, price = ${p.price}, original_price = ${p.original_price || 0},
                category = ${p.category}, subcategory = ${subcatVal}, brand = ${p.brand || ''}, description = ${p.description || ''},
                image_url = ${p.image_url}, badge = ${p.badge || ''}, in_stock = ${inStockVal}, stock_quantity = ${stockQty},
                rating = ${p.rating || 0}, review_count = ${p.review_count || 0},
                colors = ${JSON.stringify(p.colors)}, details = ${JSON.stringify(detailsWithSku)}
            WHERE id = ${id}
            RETURNING *
        `;
        return { success: true, data: prod };
    } catch (err) {
        console.error('Error updating admin product:', err);
        throw err;
    }
}

export async function adminDeleteProduct(id) {
    try {
        await sql`DELETE FROM products WHERE id = ${id}`;
        return { success: true };
    } catch (err) {
        console.error('Error deleting admin product:', err);
        throw err;
    }
}

export async function adminRenameCategory(oldName, newName) {
    try {
        await ensureSchema();
        const trimmedOld = (oldName || '').trim();
        const trimmedNew = (newName || '').trim();
        if (!trimmedOld || !trimmedNew) {
            throw new Error('Both old and new category names are required.');
        }
        if (trimmedOld.toLowerCase() === trimmedNew.toLowerCase() && trimmedOld === trimmedNew) {
            return { success: true, count: 0 };
        }

        const result = await sql`
            UPDATE products
            SET category = ${trimmedNew}
            WHERE category = ${trimmedOld}
            RETURNING id
        `;
        return { success: true, count: result.length };
    } catch (err) {
        console.error('Error renaming category:', err);
        throw err;
    }
}

export async function adminRenameSubcategory(category, oldName, newName) {
    try {
        await ensureSchema();
        const trimmedCat = (category || '').trim();
        const trimmedOld = (oldName || '').trim();
        const trimmedNew = (newName || '').trim();
        if (!trimmedOld || !trimmedNew) {
            throw new Error('Both old and new subcategory names are required.');
        }

        let result;
        if (trimmedCat && trimmedCat !== 'all') {
            result = await sql`
                UPDATE products
                SET subcategory = ${trimmedNew}
                WHERE category = ${trimmedCat} AND subcategory = ${trimmedOld}
                RETURNING id
            `;
        } else {
            result = await sql`
                UPDATE products
                SET subcategory = ${trimmedNew}
                WHERE subcategory = ${trimmedOld}
                RETURNING id
            `;
        }
        return { success: true, count: result.length };
    } catch (err) {
        console.error('Error renaming subcategory:', err);
        throw err;
    }
}

export async function adminBulkUpdateSubcategory(productIds, newSubcategory) {
    try {
        await ensureSchema();
        if (!Array.isArray(productIds) || productIds.length === 0) {
            throw new Error('No products selected.');
        }
        const trimmedSubcat = (newSubcategory || '').trim();
        const numIds = productIds.map(Number).filter(n => !isNaN(n));

        const result = await sql`
            UPDATE products
            SET subcategory = ${trimmedSubcat}
            WHERE id = ANY(${numIds})
            RETURNING id
        `;
        return { success: true, count: result.length };
    } catch (err) {
        console.error('Error bulk updating subcategory:', err);
        throw err;
    }
}

export async function adminBulkUpdateCategory(productIds, newCategory) {
    try {
        await ensureSchema();
        if (!Array.isArray(productIds) || productIds.length === 0) {
            throw new Error('No products selected.');
        }
        const trimmedCat = (newCategory || '').trim();
        if (!trimmedCat) {
            throw new Error('Please select or enter a category name.');
        }
        const numIds = productIds.map(Number).filter(n => !isNaN(n));

        const result = await sql`
            UPDATE products
            SET category = ${trimmedCat}
            WHERE id = ANY(${numIds})
            RETURNING id
        `;
        return { success: true, count: result.length };
    } catch (err) {
        console.error('Error bulk updating category:', err);
        throw err;
    }
}

export async function adminBulkUpdateCategoryAndSubcategory(productIds, { category, subcategory } = {}) {
    try {
        await ensureSchema();
        if (!Array.isArray(productIds) || productIds.length === 0) {
            throw new Error('No products selected.');
        }
        const numIds = productIds.map(Number).filter(n => !isNaN(n));
        const trimmedCat = category !== undefined ? (category || '').trim() : null;
        const trimmedSubcat = subcategory !== undefined ? (subcategory || '').trim() : null;

        if (!trimmedCat && !trimmedSubcat) {
            throw new Error('Please enter a Category or Subcategory to assign.');
        }

        let result;
        if (trimmedCat && trimmedSubcat) {
            result = await sql`
                UPDATE products
                SET category = ${trimmedCat}, subcategory = ${trimmedSubcat}
                WHERE id = ANY(${numIds})
                RETURNING id
            `;
        } else if (trimmedCat) {
            result = await sql`
                UPDATE products
                SET category = ${trimmedCat}
                WHERE id = ANY(${numIds})
                RETURNING id
            `;
        } else {
            result = await sql`
                UPDATE products
                SET subcategory = ${trimmedSubcat}
                WHERE id = ANY(${numIds})
                RETURNING id
            `;
        }
        return { success: true, count: result.length };
    } catch (err) {
        console.error('Error bulk updating category & subcategory:', err);
        throw err;
    }
}

export async function adminGetOrders() {
    try {
        return await sql`SELECT * FROM orders ORDER BY created_at DESC`;
    } catch (err) {
        console.error('Error fetching admin orders:', err);
        return [];
    }
}

export async function adminApprovePayment(orderId) {
    try {
        await sql`
            UPDATE orders 
            SET status = 'processing' 
            WHERE id = ${orderId}
        `;
        await sql`UPDATE order_tracking SET is_current = false WHERE order_id = ${orderId}`;
        await sql`
            INSERT INTO order_tracking (order_id, label, description, status, is_current, timestamp)
            VALUES (${orderId}, ${'Payment Verified'}, ${'UPI Payment received and verified by store admin.'}, ${'processing'}, true, NOW())
        `;
        return { success: true };
    } catch (err) {
        console.error('Error approving payment:', err);
        throw err;
    }
}

export async function adminDispatchOrder(orderId, { courier_name, tracking_number }) {
    try {
        const courier = (courier_name || 'DTDC').trim();
        const tracking = (tracking_number || '').trim();

        await sql`
            UPDATE orders 
            SET status = 'dispatched',
                courier_name = ${courier},
                tracking_number = ${tracking},
                dispatched_at = NOW()
            WHERE id = ${orderId}
        `;
        await sql`UPDATE order_tracking SET is_current = false WHERE order_id = ${orderId}`;
        await sql`
            INSERT INTO order_tracking (order_id, label, description, status, is_current, timestamp)
            VALUES (
                ${orderId}, 
                ${'Dispatched via ' + courier}, 
                ${tracking ? 'Consignment No: ' + tracking : 'Package handed over to courier.'}, 
                ${'dispatched'}, 
                true, 
                NOW()
            )
        `;
        return { success: true };
    } catch (err) {
        console.error('Error dispatching order:', err);
        throw err;
    }
}

export async function adminMarkDelivered(orderId) {
    try {
        await sql`
            UPDATE orders 
            SET status = 'delivered'
            WHERE id = ${orderId}
        `;
        await sql`UPDATE order_tracking SET is_current = false WHERE order_id = ${orderId}`;
        await sql`
            INSERT INTO order_tracking (order_id, label, description, status, is_current, timestamp)
            VALUES (${orderId}, ${'Delivered'}, ${'Package successfully delivered to customer.'}, ${'delivered'}, true, NOW())
        `;
        return { success: true };
    } catch (err) {
        console.error('Error marking delivered:', err);
        throw err;
    }
}

export async function adminUpdateOrderShipping(orderId, shippingCharge) {
    try {
        const numCharge = Math.max(0, Number(shippingCharge) || 0);
        const [order] = await sql`SELECT subtotal, total FROM orders WHERE id = ${orderId}`;
        const subtotal = order ? Number(order.subtotal || order.total || 0) : 0;
        const newTotal = subtotal + numCharge;
        await sql`
            UPDATE orders 
            SET delivery_fee = ${numCharge}, total = ${newTotal} 
            WHERE id = ${orderId}
        `;
        return { success: true, delivery_fee: numCharge, total: newTotal };
    } catch (err) {
        console.error('Error updating order shipping charge:', err);
        throw err;
    }
}

export async function adminCancelOrder(orderId, reason = 'Order cancelled / rejected by admin') {
    try {
        await sql`UPDATE orders SET status = 'cancelled' WHERE id = ${orderId}`;
        await sql`UPDATE order_tracking SET is_current = false WHERE order_id = ${orderId}`;
        await sql`
            INSERT INTO order_tracking (order_id, label, description, status, is_current, timestamp)
            VALUES (${orderId}, 'Order Cancelled', ${reason}, 'cancelled', true, NOW())
        `;
        return { success: true };
    } catch (err) {
        console.error('Error cancelling order:', err);
        throw err;
    }
}

export async function adminDeleteOrder(orderId) {
    try {
        await sql`DELETE FROM order_tracking WHERE order_id = ${orderId}`;
        await sql`DELETE FROM order_items WHERE order_id = ${orderId}`;
        await sql`DELETE FROM orders WHERE id = ${orderId}`;
        return { success: true };
    } catch (err) {
        console.error('Error deleting order:', err);
        throw err;
    }
}

export async function adminUpdateFullOrder(orderId, data) {
    try {
        const subtotal = Math.max(0, Number(data.subtotal) || 0);
        const deliveryFee = Math.max(0, Number(data.delivery_fee) || 0);
        const total = Math.max(0, Number(data.total) || (subtotal + deliveryFee));

        // Read existing shipping_address to merge cleanly
        const [existing] = await sql`SELECT shipping_address FROM orders WHERE id = ${orderId}`;
        let shipObj = {};
        if (existing?.shipping_address) {
            try {
                shipObj = typeof existing.shipping_address === 'string' ? JSON.parse(existing.shipping_address) : (existing.shipping_address || {});
            } catch { }
        }

        if (data.customer_shop_name !== undefined) shipObj.shopName = data.customer_shop_name;
        if (data.contact_person !== undefined) shipObj.firstName = data.contact_person;
        if (data.customer_phone !== undefined) shipObj.phone = data.customer_phone;
        if (data.customer_address !== undefined) shipObj.address = data.customer_address;
        if (data.customer_city !== undefined) shipObj.city = data.customer_city;
        if (data.customer_state !== undefined) shipObj.state = data.customer_state;
        if (data.customer_pincode !== undefined) shipObj.pincode = data.customer_pincode;

        await sql`
            UPDATE orders SET
                customer_shop_name = COALESCE(${data.customer_shop_name ?? null}, customer_shop_name),
                customer_phone = COALESCE(${data.customer_phone ?? null}, customer_phone),
                customer_address = COALESCE(${data.customer_address ?? null}, customer_address),
                customer_city = COALESCE(${data.customer_city ?? null}, customer_city),
                customer_state = COALESCE(${data.customer_state ?? null}, customer_state),
                customer_pincode = COALESCE(${data.customer_pincode ?? null}, customer_pincode),
                courier_name = COALESCE(${data.courier_name ?? null}, courier_name),
                tracking_number = COALESCE(${data.tracking_number ?? null}, tracking_number),
                subtotal = ${subtotal},
                delivery_fee = ${deliveryFee},
                total = ${total},
                shipping_address = ${JSON.stringify(shipObj)}
            WHERE id = ${orderId}
        `;

        // If items are provided, update order_items
        if (Array.isArray(data.order_items)) {
            await sql`DELETE FROM order_items WHERE order_id = ${orderId}`;
            for (const item of data.order_items) {
                const itemQty = Math.max(1, Number(item.quantity) || 1);
                const itemPrice = Math.max(0, Number(item.price) || 0);
                const itemName = (item.name || item.title || item.product_name || 'Item').trim();
                const itemSku = (item.sku || '').trim() || null;
                const itemImg = item.image_url || item.image || null;
                await sql`
                    INSERT INTO order_items (order_id, product_id, name, price, quantity, sku, image_url)
                    VALUES (${orderId}, ${item.product_id || null}, ${itemName}, ${itemPrice}, ${itemQty}, ${itemSku}, ${itemImg})
                `;
            }
        }

        return { success: true, subtotal, delivery_fee: deliveryFee, total };
    } catch (err) {
        console.error('Error updating full order:', err);
        throw err;
    }
}

export async function adminGetOrderDetails(id) {
    try {
        const [order] = await sql`SELECT * FROM orders WHERE id = ${id}`;
        if (!order) return null;

        const items = await sql`SELECT * FROM order_items WHERE order_id = ${id}`;
        const tracking = await sql`
            SELECT * FROM order_tracking 
            WHERE order_id = ${id} 
            ORDER BY timestamp ASC, id ASC
        `;

        return {
            ...order,
            order_items: items.map(i => ({ ...i, image_url: i.image_url || i.image })),
            order_tracking: tracking
        };
    } catch (err) {
        console.error('Error fetching admin order details:', err);
        return null;
    }
}

export async function adminUpdateOrderStatus(orderId, status) {
    try {
        await sql`UPDATE orders SET status = ${status} WHERE id = ${orderId}`;
        return { success: true };
    } catch (err) {
        console.error('Error updating status:', err);
        throw err;
    }
}

export async function adminAddTrackingStep(data) {
    try {
        if (data.is_current) {
            await sql`UPDATE order_tracking SET is_current = false WHERE order_id = ${data.order_id}`;
            await adminUpdateOrderStatus(data.order_id, data.status);
        }
        await sql`
            INSERT INTO order_tracking (order_id, label, description, status, is_current, timestamp)
            VALUES (${data.order_id}, ${data.label}, ${data.description || ''}, ${data.status || 'processing'}, ${Boolean(data.is_current)}, CURRENT_TIMESTAMP)
        `;
        return { success: true };
    } catch (err) {
        console.error('Error adding tracking step:', err);
        throw err;
    }
}

export async function fetchStats() {
    try {
        const [stats] = await sql`
            SELECT 
                COUNT(*)::int as "orderCount",
                SUM(total)::numeric as "totalSales"
            FROM orders
        `;
        return {
            totalSales: stats.totalSales || 0,
            orderCount: stats.orderCount || 0,
            customerCount: 0, // Requires a users table
            recentOrders: []
        };
    } catch (err) {
        return { totalSales: 0, orderCount: 0, customerCount: 0, recentOrders: [] };
    }
}

/**
 * Homepage Showcase Customization Services
 */
export async function adminGetHomepageSettings() {
    try {
        await ensureSchema();
        const rows = await sql`SELECT id, settings FROM homepage_settings`;
        const res = {};
        for (const r of rows) {
            res[r.id] = typeof r.settings === 'string' ? JSON.parse(r.settings) : r.settings;
        }
        return {
            hero_slides: Array.isArray(res.hero_slides) ? res.hero_slides : [],
            category_order: Array.isArray(res.category_order) ? res.category_order : [],
            featured_product_ids: Array.isArray(res.featured_product_ids) ? res.featured_product_ids : []
        };
    } catch (err) {
        console.error('Error fetching admin homepage settings:', err);
        return { hero_slides: [], category_order: [], featured_product_ids: [] };
    }
}

export async function adminSaveHeroSlides(slides) {
    try {
        await ensureSchema();
        await sql`
            INSERT INTO homepage_settings (id, settings, updated_at)
            VALUES ('hero_slides', ${JSON.stringify(slides)}, CURRENT_TIMESTAMP)
            ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_at = CURRENT_TIMESTAMP
        `;
        return { success: true };
    } catch (err) {
        console.error('Error saving hero slides:', err);
        throw err;
    }
}

export async function adminSaveCategoryOrder(order) {
    try {
        await ensureSchema();
        await sql`
            INSERT INTO homepage_settings (id, settings, updated_at)
            VALUES ('category_order', ${JSON.stringify(order)}, CURRENT_TIMESTAMP)
            ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_at = CURRENT_TIMESTAMP
        `;
        return { success: true };
    } catch (err) {
        console.error('Error saving category order:', err);
        throw err;
    }
}

export async function adminSaveFeaturedProducts(productIds) {
    try {
        await ensureSchema();
        const cleanIds = (productIds || []).map(Number).filter(n => !isNaN(n));
        await sql`
            INSERT INTO homepage_settings (id, settings, updated_at)
            VALUES ('featured_product_ids', ${JSON.stringify(cleanIds)}, CURRENT_TIMESTAMP)
            ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_at = CURRENT_TIMESTAMP
        `;
        if (cleanIds.length > 0) {
            await sql`UPDATE products SET is_featured = (id = ANY(${cleanIds}))`;
        } else {
            await sql`UPDATE products SET is_featured = FALSE`;
        }
        return { success: true };
    } catch (err) {
        console.error('Error saving featured products:', err);
        throw err;
    }
}

export async function adminToggleProductFeatured(productId, isFeatured) {
    try {
        await ensureSchema();
        const id = Number(productId);
        await sql`UPDATE products SET is_featured = ${isFeatured} WHERE id = ${id}`;

        const rows = await sql`SELECT settings FROM homepage_settings WHERE id = 'featured_product_ids'`;
        let list = [];
        if (rows.length > 0) {
            list = typeof rows[0].settings === 'string' ? JSON.parse(rows[0].settings) : (rows[0].settings || []);
        }
        list = list.map(Number).filter(n => !isNaN(n));
        if (isFeatured) {
            if (!list.includes(id)) list.push(id);
        } else {
            list = list.filter(item => item !== id);
        }
        await sql`
            INSERT INTO homepage_settings (id, settings, updated_at)
            VALUES ('featured_product_ids', ${JSON.stringify(list)}, CURRENT_TIMESTAMP)
            ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_at = CURRENT_TIMESTAMP
        `;
        return { success: true, is_featured: isFeatured };
    } catch (err) {
        console.error('Error toggling product featured:', err);
        throw err;
    }
}
