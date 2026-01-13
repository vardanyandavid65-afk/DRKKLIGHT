const db = require('./db');

(async () => {
    try {
        const res = await db.query('SELECT count(*) FROM articles');
        console.log('Article count:', res.rows[0].count);
        
        const sample = await db.query('SELECT title, category FROM articles LIMIT 3');
        console.log('Sample articles:', sample.rows);
    } catch (err) {
        console.error(err);
    }
})();
