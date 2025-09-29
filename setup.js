#!/usr/bin/env node

/**
 * Ghoulwire Setup Script
 * This script helps set up and run the Ghoulwire news monitoring system.
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  red: '\x1b[31m'
};

console.log(`
${colors.bright}${colors.cyan}=================================================
  GHOULWIRE - PERSONAL NEWS MONITORING SETUP
=================================================
${colors.reset}
This script will help you set up and run Ghoulwire.
`);

// Check if required files exist
const requiredFiles = ['Webapp.html', 'server.js'];
const missingFiles = requiredFiles.filter(file => !fs.existsSync(path.join(process.cwd(), file)));

if (missingFiles.length > 0) {
  console.error(`${colors.red}Error: The following required files are missing:${colors.reset}`);
  missingFiles.forEach(file => console.error(`- ${file}`));
  console.error(`\nPlease make sure these files are in the current directory.`);
  process.exit(1);
}

// Check if Node.js dependencies are installed
function checkDependencies() {
  console.log(`\n${colors.yellow}Checking dependencies...${colors.reset}`);
  
  const dependencies = ['ws', 'xml2js'];
  const missingDeps = [];
  
  for (const dep of dependencies) {
    try {
      require.resolve(dep);
      console.log(`✅ ${dep} is installed`);
    } catch (e) {
      missingDeps.push(dep);
      console.log(`❌ ${dep} is not installed`);
    }
  }
  
  if (missingDeps.length > 0) {
    console.log(`\n${colors.yellow}Installing missing dependencies...${colors.reset}`);
    try {
      execSync(`npm install ${missingDeps.join(' ')}`, { stdio: 'inherit' });
      console.log(`${colors.green}Dependencies installed successfully!${colors.reset}`);
    } catch (error) {
      console.error(`${colors.red}Failed to install dependencies. Please run manually:${colors.reset}`);
      console.error(`npm install ${missingDeps.join(' ')}`);
      process.exit(1);
    }
  }
}

// Configure RSS feeds
function configureFeeds() {
  return new Promise((resolve) => {
    console.log(`\n${colors.yellow}RSS Feed Configuration${colors.reset}`);
    console.log(`The default configuration includes popular tech news feeds.`);
    
    rl.question(`Do you want to customize the RSS feeds? (y/N): `, (answer) => {
      if (answer.toLowerCase() === 'y') {
        customizeFeeds().then(resolve);
      } else {
        console.log(`${colors.green}Using default RSS feeds.${colors.reset}`);
        resolve();
      }
    });
  });
}

// Customize RSS feeds
function customizeFeeds() {
  return new Promise((resolve) => {
    const serverJsPath = path.join(process.cwd(), 'server.js');
    let serverJs = fs.readFileSync(serverJsPath, 'utf8');
    
    // Extract current feeds
    const feedsMatch = serverJs.match(/const RSS_FEEDS = \[([\s\S]*?)\];/);
    if (!feedsMatch) {
      console.error(`${colors.red}Could not find RSS_FEEDS in server.js${colors.reset}`);
      resolve();
      return;
    }
    
    console.log(`\n${colors.cyan}Current feeds:${colors.reset}`);
    const feedsStr = feedsMatch[1];
    const feedRegex = /{\s*url:\s*['"]([^'"]+)['"]\s*,\s*name:\s*['"]([^'"]+)['"]\s*}/g;
    let match;
    const feeds = [];
    
    while ((match = feedRegex.exec(feedsStr)) !== null) {
      feeds.push({ url: match[1], name: match[2] });
      console.log(`${feeds.length}. ${match[2]}: ${match[1]}`);
    }
    
    console.log(`\n${colors.cyan}Options:${colors.reset}`);
    console.log(`1. Add a new feed`);
    console.log(`2. Remove a feed`);
    console.log(`3. Done customizing`);
    
    rl.question(`\nEnter option (1-3): `, (option) => {
      if (option === '1') {
        rl.question(`Enter feed URL: `, (url) => {
          rl.question(`Enter feed name: `, (name) => {
            feeds.push({ url, name });
            console.log(`${colors.green}Feed added!${colors.reset}`);
            
            // Update server.js
            const newFeedsStr = feeds.map(feed => `  { url: '${feed.url}', name: '${feed.name}' }`).join(',\n');
            serverJs = serverJs.replace(/const RSS_FEEDS = \[([\s\S]*?)\];/, `const RSS_FEEDS = [\n${newFeedsStr}\n];`);
            fs.writeFileSync(serverJsPath, serverJs);
            
            customizeFeeds().then(resolve);
          });
        });
      } else if (option === '2') {
        rl.question(`Enter feed number to remove (1-${feeds.length}): `, (num) => {
          const index = parseInt(num) - 1;
          if (index >= 0 && index < feeds.length) {
            const removed = feeds.splice(index, 1)[0];
            console.log(`${colors.green}Removed feed: ${removed.name}${colors.reset}`);
            
            // Update server.js
            const newFeedsStr = feeds.map(feed => `  { url: '${feed.url}', name: '${feed.name}' }`).join(',\n');
            serverJs = serverJs.replace(/const RSS_FEEDS = \[([\s\S]*?)\];/, `const RSS_FEEDS = [\n${newFeedsStr}\n];`);
            fs.writeFileSync(serverJsPath, serverJs);
            
            customizeFeeds().then(resolve);
          } else {
            console.log(`${colors.red}Invalid feed number${colors.reset}`);
            customizeFeeds().then(resolve);
          }
        });
      } else {
        resolve();
      }
    });
  });
}

// Configure update interval
function configureInterval() {
  return new Promise((resolve) => {
    console.log(`\n${colors.yellow}Update Interval Configuration${colors.reset}`);
    console.log(`The default update interval is 10 minutes.`);
    
    rl.question(`Enter update interval in minutes (default: 10): `, (answer) => {
      let interval = parseInt(answer);
      if (isNaN(interval) || interval < 1) {
        interval = 10;
      }
      
      const serverJsPath = path.join(process.cwd(), 'server.js');
      let serverJs = fs.readFileSync(serverJsPath, 'utf8');
      
      // Update interval in server.js
      serverJs = serverJs.replace(/const UPDATE_INTERVAL = \d+ \* 60 \* 1000;/, `const UPDATE_INTERVAL = ${interval} * 60 * 1000;`);
      fs.writeFileSync(serverJsPath, serverJs);
      
      console.log(`${colors.green}Update interval set to ${interval} minutes.${colors.reset}`);
      resolve();
    });
  });
}

// Start the server
function startServer() {
  return new Promise((resolve) => {
    console.log(`\n${colors.yellow}Server Configuration${colors.reset}`);
    
    rl.question(`Enter port number (default: 8080): `, (answer) => {
      let port = parseInt(answer);
      if (isNaN(port) || port < 1 || port > 65535) {
        port = 8080;
      }
      
      const serverJsPath = path.join(process.cwd(), 'server.js');
      let serverJs = fs.readFileSync(serverJsPath, 'utf8');
      
      // Update port in server.js
      serverJs = serverJs.replace(/const PORT = process\.env\.PORT \|\| \d+;/, `const PORT = process.env.PORT || ${port};`);
      fs.writeFileSync(serverJsPath, serverJs);
      
      console.log(`\n${colors.green}Configuration complete!${colors.reset}`);
      console.log(`\n${colors.cyan}Starting Ghoulwire server on port ${port}...${colors.reset}`);
      
      rl.question(`Press Enter to start the server or Ctrl+C to exit...`, () => {
        rl.close();
        
        try {
          console.log(`\n${colors.bright}${colors.magenta}Server starting...${colors.reset}`);
          console.log(`${colors.cyan}Access the web interface at: ${colors.bright}http://localhost:${port}${colors.reset}`);
          console.log(`${colors.yellow}Press Ctrl+C to stop the server${colors.reset}\n`);
          
          execSync(`node server.js`, { stdio: 'inherit' });
        } catch (error) {
          // This will only execute if the server is stopped
          console.log(`\n${colors.yellow}Server stopped.${colors.reset}`);
        }
        
        resolve();
      });
    });
  });
}

// Main function
async function main() {
  try {
    checkDependencies();
    await configureFeeds();
    await configureInterval();
    await startServer();
  } catch (error) {
    console.error(`${colors.red}An error occurred:${colors.reset}`, error);
  }
}

// Run the main function
main();