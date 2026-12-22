/* =====================================================================================
   Team 56 - Milestone 3 - our own helpers for the website pages
   Run after the given database script and seed_data.sql.
   (The website also creates them by itself on start-up if they are missing.)
   They only READ data; all actions still go through the Milestone 2 procedures.
   ===================================================================================== */
USE LocalDeliveryMarketplace_Team_00;   -- change to your database name if it is different
GO

-- Product categories that can be browsed (available products of Active businesses)
IF OBJECT_ID('dbo.t56_ProductCategories', 'V') IS NOT NULL DROP VIEW dbo.t56_ProductCategories;
GO
CREATE VIEW dbo.t56_ProductCategories
AS
SELECT p.category, COUNT(*) AS products
FROM Product p
JOIN Business b ON b.business_id = p.business_id
WHERE p.is_available = 1 AND b.status = 'Active'
GROUP BY p.category;
GO

-- Active businesses in the zone of the customer's active address (customer home page)
IF OBJECT_ID('dbo.t56_BusinessesNearMe', 'IF') IS NOT NULL DROP FUNCTION dbo.t56_BusinessesNearMe;
GO
CREATE FUNCTION dbo.t56_BusinessesNearMe (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT b.business_id, b.name AS business_name, b.description,
           CASE WHEN r.business_id IS NOT NULL THEN 'Restaurant' ELSE 'Pharmacy' END AS business_type,
           ISNULL(r.cuisine_type, ph.pharmacy_type) AS subtype,
           b.expected_delivery_time
    FROM Business b
    JOIN Address a ON a.customer_id = @customer_id AND a.is_active = 1 AND a.zone_id = b.zone_id
    LEFT JOIN Restaurant r ON r.business_id = b.business_id
    LEFT JOIN Pharmacy ph ON ph.business_id = b.business_id
    WHERE b.status = 'Active'
);
GO

-- Businesses the customer marked as favorite (to show the heart as filled)
IF OBJECT_ID('dbo.t56_MyFavoriteBusinesses', 'IF') IS NOT NULL DROP FUNCTION dbo.t56_MyFavoriteBusinesses;
GO
CREATE FUNCTION dbo.t56_MyFavoriteBusinesses (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT b.business_id, b.name AS business_name, b.status
    FROM Favorite_Business fb
    JOIN Business b ON b.business_id = fb.business_id
    WHERE fb.customer_id = @customer_id
);
GO

-- The written reviews of a business (business page and partner performance page)
IF OBJECT_ID('dbo.t56_BusinessReviews', 'IF') IS NOT NULL DROP FUNCTION dbo.t56_BusinessReviews;
GO
CREATE FUNCTION dbo.t56_BusinessReviews (@business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT f.feedback_id, f.headline, f.description, f.rating, f.feedback_date,
           u.first_name AS customer_first_name
    FROM Feedback f
    JOIN SubOrder s ON s.suborder_id = f.suborder_id
    JOIN Orders o ON o.order_id = s.order_id
    JOIN Cart c ON c.cart_id = o.cart_id
    JOIN Users u ON u.user_id = c.customer_id
    WHERE s.business_id = @business_id
);
GO

-- The products inside an order (order details page)
IF OBJECT_ID('dbo.t56_OrderItems', 'IF') IS NOT NULL DROP FUNCTION dbo.t56_OrderItems;
GO
CREATE FUNCTION dbo.t56_OrderItems (@order_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT p.business_id, p.product_id, p.name AS product_name, ci.quantity, ci.notes, ci.unit_price
    FROM Orders o
    JOIN CartItem ci ON ci.cart_id = o.cart_id
    JOIN Product p ON p.product_id = ci.product_id
    WHERE o.order_id = @order_id
);
GO

-- Name of the signed-in user for the top bar (partners have no profile helper)
IF OBJECT_ID('dbo.t56_UserName', 'IF') IS NOT NULL DROP FUNCTION dbo.t56_UserName;
GO
CREATE FUNCTION dbo.t56_UserName (@user_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT first_name, last_name FROM Users WHERE user_id = @user_id
);
GO

-- First and last order dates, to pre-fill the date ranges of the reports
IF OBJECT_ID('dbo.t56_OrderDateRange', 'V') IS NOT NULL DROP VIEW dbo.t56_OrderDateRange;
GO
CREATE VIEW dbo.t56_OrderDateRange
AS
SELECT CAST(MIN(order_date) AS DATE) AS first_order_date,
       CAST(MAX(order_date) AS DATE) AS last_order_date
FROM Orders;
GO

-- Business page: the shop's open orders (not yet delivered or cancelled), one row per product,
-- shown as order tickets. Read only.
IF OBJECT_ID('dbo.t56_BusinessOpenOrders', 'IF') IS NOT NULL DROP FUNCTION dbo.t56_BusinessOpenOrders;
GO
CREATE FUNCTION dbo.t56_BusinessOpenOrders (@business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT s.suborder_id, s.order_id, o.order_date, z.zone_name, s.status, s.total_price,
           ru.first_name AS rider_first_name, d.assigned_at, d.picked_up_at,
           p.product_id, p.name AS product_name, ci.quantity, ci.notes
    FROM SubOrder s
    JOIN Orders o ON o.order_id = s.order_id
    JOIN Zone z ON z.zone_id = o.zone_id
    JOIN CartItem ci ON ci.cart_id = o.cart_id
    JOIN Product p ON p.product_id = ci.product_id AND p.business_id = s.business_id
    LEFT JOIN Delivery d ON d.suborder_id = s.suborder_id
    LEFT JOIN Users ru ON ru.user_id = d.rider_id
    WHERE s.business_id = @business_id AND s.status IN ('Placed', 'Assigned', 'Picked Up')
);
GO

-- City pulse (admin home) and zone map (customer home): what is moving in each zone right now. Read only.
IF OBJECT_ID('dbo.t56_ZonePulse', 'V') IS NOT NULL DROP VIEW dbo.t56_ZonePulse;
GO
CREATE VIEW dbo.t56_ZonePulse
AS
SELECT z.zone_id, z.zone_name, z.delivery_fee,
       (SELECT COUNT(*) FROM SubOrder s JOIN Orders o ON o.order_id = s.order_id
        WHERE o.zone_id = z.zone_id AND s.status IN ('Placed', 'Assigned', 'Picked Up')) AS parts_on_the_way,
       (SELECT COUNT(*) FROM Rider r JOIN Users u ON u.user_id = r.rider_id
        WHERE r.zone_id = z.zone_id AND r.is_available = 1 AND u.account_status = 'Active') AS riders_free,
       (SELECT COUNT(*) FROM Orders o
        WHERE o.zone_id = z.zone_id AND CAST(o.order_date AS DATE) = CAST(GETDATE() AS DATE)) AS orders_today
FROM Zone z;
GO

-- Live activity feed (admin home): what happened on the platform, newest first. Read only.
IF OBJECT_ID('dbo.t56_ActivityFeed', 'V') IS NOT NULL DROP VIEW dbo.t56_ActivityFeed;
GO
CREATE VIEW dbo.t56_ActivityFeed
AS
SELECT 'order' AS kind, o.order_date AS happened_at, o.order_id, cu.first_name AS who,
       CAST(NULL AS VARCHAR(100)) AS business_name, z.zone_name, CAST(NULL AS INT) AS rating
FROM Orders o
JOIN Cart c ON c.cart_id = o.cart_id
JOIN Users cu ON cu.user_id = c.customer_id
JOIN Zone z ON z.zone_id = o.zone_id
UNION ALL
SELECT 'assigned', d.assigned_at, s.order_id, ru.first_name, b.name, z.zone_name, NULL
FROM Delivery d
JOIN SubOrder s ON s.suborder_id = d.suborder_id
JOIN Business b ON b.business_id = s.business_id
JOIN Zone z ON z.zone_id = b.zone_id
JOIN Users ru ON ru.user_id = d.rider_id
UNION ALL
SELECT 'pickup', d.picked_up_at, s.order_id, ru.first_name, b.name, z.zone_name, NULL
FROM Delivery d
JOIN SubOrder s ON s.suborder_id = d.suborder_id
JOIN Business b ON b.business_id = s.business_id
JOIN Zone z ON z.zone_id = b.zone_id
JOIN Users ru ON ru.user_id = d.rider_id
WHERE d.picked_up_at IS NOT NULL
UNION ALL
SELECT 'delivered', d.delivered_at, s.order_id, ru.first_name, b.name, z.zone_name, NULL
FROM Delivery d
JOIN SubOrder s ON s.suborder_id = d.suborder_id
JOIN Business b ON b.business_id = s.business_id
JOIN Zone z ON z.zone_id = b.zone_id
JOIN Users ru ON ru.user_id = d.rider_id
WHERE d.delivered_at IS NOT NULL
UNION ALL
SELECT 'review', f.feedback_date, s.order_id, cu.first_name, b.name, z.zone_name, f.rating
FROM Feedback f
JOIN SubOrder s ON s.suborder_id = f.suborder_id
JOIN Orders o ON o.order_id = s.order_id
JOIN Cart c ON c.cart_id = o.cart_id
JOIN Users cu ON cu.user_id = c.customer_id
JOIN Business b ON b.business_id = s.business_id
JOIN Zone z ON z.zone_id = b.zone_id;
GO

-- "Your usual?" on a shop page: the product this customer ordered most often from that shop. Read only.
IF OBJECT_ID('dbo.t56_MyUsual', 'IF') IS NOT NULL DROP FUNCTION dbo.t56_MyUsual;
GO
CREATE FUNCTION dbo.t56_MyUsual (@customer_id INT, @business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT TOP 1 p.product_id, p.name AS product_name, COUNT(DISTINCT o.order_id) AS times,
           MAX(ci.quantity) AS quantity, MAX(ci.notes) AS notes, MAX(o.order_date) AS last_ordered
    FROM Orders o
    JOIN Cart c ON c.cart_id = o.cart_id
    JOIN CartItem ci ON ci.cart_id = c.cart_id
    JOIN Product p ON p.product_id = ci.product_id
    WHERE c.customer_id = @customer_id AND p.business_id = @business_id AND o.status <> 'Cancelled'
    GROUP BY p.product_id, p.name
    ORDER BY COUNT(DISTINCT o.order_id) DESC, MAX(o.order_date) DESC
);
GO

-- Birthday surprise (customer home): the date of birth the customer registered with. Read only.
IF OBJECT_ID('dbo.t56_MyBirthday', 'IF') IS NOT NULL DROP FUNCTION dbo.t56_MyBirthday;
GO
CREATE FUNCTION dbo.t56_MyBirthday (@customer_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT u.dob FROM Users u JOIN Customer c ON c.customer_id = u.user_id WHERE u.user_id = @customer_id
);
GO

-- Rider contact on the customer's order page: phone, vehicle and plate of the rider of each part. Read only.
IF OBJECT_ID('dbo.t56_RiderContact', 'IF') IS NOT NULL DROP FUNCTION dbo.t56_RiderContact;
GO
CREATE FUNCTION dbo.t56_RiderContact (@order_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT s.suborder_id, r.rider_id, r.vehicle_type, r.plate_no,
           (SELECT MIN(up.phone) FROM User_Phone up WHERE up.user_id = r.rider_id) AS phone
    FROM SubOrder s
    JOIN Delivery d ON d.suborder_id = s.suborder_id
    JOIN Rider r ON r.rider_id = d.rider_id
    WHERE s.order_id = @order_id
);
GO

-- Partner "rush hour" heat map: the date and time of every order part of a business that was not cancelled. Read only.
IF OBJECT_ID('dbo.t56_BusinessOrderTimes', 'IF') IS NOT NULL DROP FUNCTION dbo.t56_BusinessOrderTimes;
GO
CREATE FUNCTION dbo.t56_BusinessOrderTimes (@business_id INT)
RETURNS TABLE
AS
RETURN
(
    SELECT s.suborder_id, o.order_date, s.total_price
    FROM SubOrder s
    JOIN Orders o ON o.order_id = s.order_id
    WHERE s.business_id = @business_id AND s.status <> 'Cancelled'
);
GO
