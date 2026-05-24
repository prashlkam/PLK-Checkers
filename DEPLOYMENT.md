# Deploying Plk Checkers to Azure App Service on Linux

## Prerequisites
- Azure CLI installed
- Node.js installed
- Git installed

## Deployment Steps

### 1. Create Azure App Service Plan
```bash
az group create --name plkcheckers-rg --location eastus
az appservice plan create --name plkcheckers-plan --resource-group plkcheckers-rg --sku B1 --is-linux
```

### 2. Create Web App
```bash
az webapp create --resource-group plkcheckers-rg --plan plkcheckers-plan --name <your-app-name> --runtime "NODE|18-lts"
```

### 3. Configure Startup Command
```bash
az webapp config set --resource-group plkcheckers-rg --name <your-app-name> --startup-file "npm start"
```

### 4. Deploy Code
#### Option A: Local Git Deployment
```bash
# Set up deployment user (if not already set)
az webapp deployment user set --username <username> --password <password>

# Configure local git
az webapp deployment source config-local-git --resource-group plkcheckers-rg --name <your-app-name>

# Add Azure remote and push
git remote add azure <deployment-local-git-url-from-above>
git push azure main
```

#### Option B: Zip Deploy
```bash
# Create deployment package
zip -r deploy.zip . -x "*.git*" "node_modules/*" ".opencode/*"

# Deploy
az webapp deployment source config-zip --resource-group plkcheckers-rg --name <your-app-name> --src deploy.zip
```

### 5. Application Settings (Optional)
If you need to configure specific Node.js version:
```bash
az webapp config set --resource-group plkcheckers-rg --name <your-app-name> --linux-fx-version "NODE|18-lts"
```

## Project Structure
- `server.js` - Express server that serves static files
- `package.json` - Defines start script and dependencies
- `app.js` - Main game logic
- `index.html` - Game interface
- `styles.css` - Styling
- `startup.sh` - Optional startup script

## Azure App Service Configuration Notes
1. The app uses Express.js to serve static files and handle routing
2. All routes serve `index.html` for SPA-like behavior
3. Static assets (JS, CSS, images) are served directly
4. Port is configured via `process.env.PORT` (provided by Azure)
5. No additional configuration needed for WebSockets or other features

## Troubleshooting
- Check logs with: `az webapp log tail --resource-group plkcheckers-rg --name <your-app-name>`
- Ensure `npm start` works locally before deploying
- Verify that `server.js` is in the root directory
- Make sure `package.json` has a valid "start" script