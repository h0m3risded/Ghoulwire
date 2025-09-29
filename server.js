// Simple WebSocket server for Ghoulwire with RSS feed integration
const WebSocket = require('ws');
const http = require('http');
const https = require('https');
const { parseString } = require('xml2js');
const fs = require('fs');
const path = require('path');

// Configuration - Edit these values
const PORT = process.env.PORT || 8080;
const UPDATE_INTERVAL = 10 * 60 * 1000; // 10 minutes in milliseconds
const MAX_HEADLINES = 20;

// RSS feeds to monitor - Add or remove feeds as needed
const RSS_FEEDS = [
  { url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', name: 'BBC Tech' },
  { url: 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml', name: 'NY Times Tech' },
  { url: 'https://feeds.arstechnica.com/arstechnica/technology-lab', name: 'Ars Technica' },
  { url: 'https://www.wired.com/feed/rss', name: 'Wired' },
  { url: 'https://feeds.feedburner.com/TechCrunch/', name: 'TechCrunch' }
];

// Create a simple HTTP server to serve the client
const server = http.createServer((req, res) => {
  if (req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    fs.readFile(path.join(__dirname, 'Webapp.html'), (err, data) => {
      if (err) {
        res.end('Error loading Webapp.html. Make sure it exists in the same directory.');
      } else {
        res.end(data);
      }
    });
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

// Create a WebSocket server
const wss = new WebSocket.Server({ server });

// Store headlines
let headlines = [];

// Store connected clients
const clients = new Set();

// Fetch RSS feed
function fetchRSS(feed) {
  return new Promise((resolve, reject) => {
    const protocol = feed.url.startsWith('https') ? https : http;
    
    protocol.get(feed.url, (res) => {
      if (res.statusCode !== 200) {
        reject(new Error(`Failed to fetch ${feed.url}: ${res.statusCode}`));
        return;
      }
      
      let xml = '';
      res.on('data', (chunk) => {
        xml += chunk;
      });
      
      res.on('end', () => {
        parseString(xml, (err, result) => {
          if (err) {
            reject(err);
            return;
          }
          
          try {
            const items = result.rss.channel[0].item;
            const parsedItems = items.map(item => ({
              type: 'alert',
              title: item.title[0],
              source: feed.name,
              link: item.link[0],
              time: item.pubDate ? new Date(item.pubDate[0]).toISOString() : new Date().toISOString()
            })).slice(0, 5); // Get top 5 headlines from each feed
            
            resolve(parsedItems);
          } catch (e) {
            reject(e);
          }
        });
      });
    }).on('error', (err) => {
      console.error(`Error fetching ${feed.url}:`, err.message);
      resolve([]); // Return empty array on error to continue with other feeds
    });
  });
}

// Update headlines from all feeds
async function updateHeadlines() {
  try {
    console.log('Fetching headlines from RSS feeds...');
    
    const allHeadlinesPromises = RSS_FEEDS.map(feed => fetchRSS(feed));
    const allHeadlinesArrays = await Promise.all(allHeadlinesPromises);
    
    // Flatten array of arrays and sort by date (newest first)
    const newHeadlines = allHeadlinesArrays
      .flat()
      .sort((a, b) => new Date(b.time) - new Date(a.time))
      .slice(0, MAX_HEADLINES);
    
    headlines = newHeadlines;
    
    // Broadcast to all connected clients
    clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({
          type: 'headlines',
          data: headlines
        }));
      }
    });
    
    console.log(`Updated ${headlines.length} headlines`);
  } catch (error) {
    console.error('Error updating headlines:', error);
  }
}

// Handle new connections
wss.on('connection', (ws) => {
  console.log('New client connected');
  clients.add(ws);
  
  // Send welcome message
  ws.send(JSON.stringify({
    type: 'alert',
    title: 'Connected to Ghoulwire Server',
    source: 'System',
    time: new Date().toISOString()
  }));
  
  // Send current headlines
  if (headlines.length > 0) {
    ws.send(JSON.stringify({
      type: 'headlines',
      data: headlines
    }));
  }
  
  // Handle messages from clients
  ws.on('message', (message) => {
    console.log('Received:', message);
    try {
      const data = JSON.parse(message);
      
      // Handle different message types
      if (data.type === 'refresh') {
        updateHeadlines();
      }
    } catch (e) {
      console.error('Error processing message:', e);
    }
  });
  
  // Handle client disconnection
  ws.on('close', () => {
    console.log('Client disconnected');
    clients.delete(ws);
  });
});

// Initial headlines update
updateHeadlines();

// Schedule regular updates
setInterval(updateHeadlines, UPDATE_INTERVAL);

// Start the server
server.listen(PORT, () => {
  console.log(`
========================================================
  GHOULWIRE SERVER STARTED
========================================================
  Server running at:
  - http://localhost:${PORT} (Web interface)
  - ws://localhost:${PORT} (WebSocket)
  
  RSS feeds being monitored:
  ${RSS_FEEDS.map(feed => `  - ${feed.name}: ${feed.url}`).join('\n')}
  
  Headlines update every ${UPDATE_INTERVAL / 60000} minutes
  
  To use:
  1. Open http://localhost:${PORT} in your browser
  2. Or connect to ws://localhost:${PORT} from your app
========================================================
`);
});