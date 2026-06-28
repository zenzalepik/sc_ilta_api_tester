const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = 3456;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static('public'));

app.all('/proxy', async (req, res) => {
  const { method, url, headers, body, params } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required' });

  const startTime = Date.now();
  try {
    const config = {
      method: method || 'GET',
      url,
      headers: headers || {},
      params: params || {},
      validateStatus: () => true,
      responseType: 'text',
    };
    if (body && ['POST', 'PUT', 'PATCH'].includes(method)) {
      const contentType = (headers?.['Content-Type'] || headers?.['content-type'] || '').toLowerCase();
      if (contentType.includes('application/json')) {
        config.data = JSON.parse(body);
      } else if (contentType.includes('application/x-www-form-urlencoded')) {
        const params = new URLSearchParams();
        if (typeof body === 'string') {
          body.split('&').forEach(pair => {
            const [k, v] = pair.split('=');
            params.append(decodeURIComponent(k), decodeURIComponent(v));
          });
        }
        config.data = params.toString();
        config.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      } else {
        config.data = body;
      }
    }
    const response = await axios(config);
    const elapsed = Date.now() - startTime;
    const resHeaders = Object.entries(response.headers).map(([key, value]) => ({ key, value: String(value) }));
    res.json({
      status: response.status,
      statusText: response.statusText,
      headers: resHeaders,
      data: typeof response.data === 'object' ? JSON.stringify(response.data, null, 2) : String(response.data),
      elapsed,
    });
  } catch (err) {
    const elapsed = Date.now() - startTime;
    res.json({
      status: 0,
      statusText: 'Network Error',
      headers: [],
      data: err.message,
      elapsed,
    });
  }
});

app.listen(PORT, () => {
  console.log(`ILTA API Tester running at http://localhost:${PORT}`);
});
