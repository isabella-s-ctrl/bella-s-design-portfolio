module.exports = function handler(req, res) {
    res.statusCode = 404;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Not found');
};
