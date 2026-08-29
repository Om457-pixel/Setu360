# Setu360 Deployment Guide

This guide will help you deploy Setu360 to production with Vercel (frontend) and Render (backend).

## Architecture

- **Frontend**: Next.js app deployed to Vercel
- **Backend**: Go API server deployed to Render
- **Communication**: Frontend calls backend API via HTTPS

## Prerequisites

1. [GitHub account](https://github.com) (to push your code)
2. [Vercel account](https://vercel.com) (free tier available)
3. [Render account](https://render.com) (free tier available)
4. Git installed on your machine

## Step 1: Push Code to GitHub

If you haven't already, initialize git and push your code:

```bash
# Navigate to project root
cd "c:\Users\pansa\OneDrive\Desktop\setu 360\Setu360-main"

# Initialize git (if not already initialized)
git init

# Add all files
git add .

# Commit
git commit -m "Initial commit - Setu360 deployment ready"

# Create a new repository on GitHub, then:
git remote add origin https://github.com/YOUR_USERNAME/setu360.git
git branch -M main
git push -u origin main
```

## Step 2: Deploy Backend to Render

### Option A: Using Render Dashboard (Recommended)

1. Go to [Render Dashboard](https://dashboard.render.com/)
2. Click **"New +"** → **"Web Service"**
3. Connect your GitHub repository
4. Configure the service:
   - **Name**: `setu360-backend`
   - **Region**: Choose closest to your users
   - **Branch**: `main`
   - **Root Directory**: `backend`
   - **Runtime**: `Go`
   - **Build Command**: `go build -o bin/setu360-api`
   - **Start Command**: `./bin/setu360-api`
   - **Instance Type**: Free (or paid for better performance)
5. Add Environment Variables:
   - `PORT` = `8080`
6. Click **"Create Web Service"**
7. Wait for deployment (5-10 minutes)
8. **Copy your backend URL** (e.g., `https://setu360-backend.onrender.com`)

### Option B: Using render.yaml (Automatic)

1. Go to [Render Dashboard](https://dashboard.render.com/)
2. Click **"New +"** → **"Blueprint"**
3. Connect your GitHub repository
4. Render will detect `render.yaml` and configure automatically
5. Click **"Apply"**
6. **Copy your backend URL** after deployment

## Step 3: Deploy Frontend to Vercel

### Using Vercel Dashboard

1. Go to [Vercel Dashboard](https://vercel.com/dashboard)
2. Click **"Add New..."** → **"Project"**
3. Import your GitHub repository
4. Configure the project:
   - **Framework Preset**: Next.js (should auto-detect)
   - **Root Directory**: `frontend`
   - **Build Command**: `npm run build` (auto-detected)
   - **Output Directory**: `.next` (auto-detected)
5. Add Environment Variable:
   - **Name**: `NEXT_PUBLIC_API_BASE`
   - **Value**: `https://YOUR_BACKEND_URL.onrender.com/api`
   - Replace `YOUR_BACKEND_URL` with the URL from Step 2
6. Click **"Deploy"**
7. Wait for deployment (3-5 minutes)
8. Your app will be live at `https://your-project.vercel.app`

### Using Vercel CLI (Alternative)

```bash
# Install Vercel CLI
npm i -g vercel

# Navigate to frontend directory
cd frontend

# Login to Vercel
vercel login

# Deploy
vercel --prod

# Set environment variable
vercel env add NEXT_PUBLIC_API_BASE production
# Enter: https://YOUR_BACKEND_URL.onrender.com/api
```

## Step 4: Update Backend URL in Frontend

After getting your Render backend URL, update the frontend environment variable:

1. Go to your Vercel project settings
2. Navigate to **"Settings"** → **"Environment Variables"**
3. Update `NEXT_PUBLIC_API_BASE` with your actual Render backend URL
4. Redeploy the frontend (Vercel will auto-redeploy on git push)

Or update locally and redeploy:

```bash
# Edit frontend/.env.production with your backend URL
# Then commit and push
git add .
git commit -m "Update production API URL"
git push
```

## Step 5: Verify Deployment

### Test Backend
Visit: `https://YOUR_BACKEND_URL.onrender.com/api/health`

You should see:
```json
{
  "status": "ok",
  "service": "setu360-api",
  "ulbs": 19,
  "indicators": ...,
  "observations": ...
}
```

### Test Frontend
Visit: `https://your-project.vercel.app`

The dashboard should load with data from the backend.

## Troubleshooting

### Backend Issues

**Problem**: Backend fails to start
- Check Render logs in dashboard
- Ensure Go version is compatible (1.19+)
- Verify build command completed successfully

**Problem**: Backend deploys but health check fails
- Check if PORT environment variable is set
- Review application logs for errors
- Ensure `/api/health` endpoint is accessible

### Frontend Issues

**Problem**: Frontend can't connect to backend
- Verify `NEXT_PUBLIC_API_BASE` is set correctly
- Check browser console for CORS errors
- Ensure backend URL includes `/api` path

**Problem**: Build fails on Vercel
- Check if all dependencies are in package.json
- Review build logs for specific errors
- Ensure Node.js version is compatible (18+)

### CORS Issues

If you see CORS errors, the backend already has CORS configured in `main.go`:
```go
app.Use(cors.New(cors.Config{
    AllowOrigins: "*",
    AllowMethods: "GET,POST,OPTIONS",
    AllowHeaders: "Content-Type",
}))
```

For production, you may want to restrict `AllowOrigins` to your Vercel domain:
```go
AllowOrigins: "https://your-project.vercel.app",
```

## Custom Domains (Optional)

### Vercel Custom Domain
1. Go to Vercel project **"Settings"** → **"Domains"**
2. Add your custom domain
3. Update DNS records as instructed

### Render Custom Domain
1. Go to Render service **"Settings"** → **"Custom Domain"**
2. Add your custom domain
3. Update DNS records (CNAME to Render)

## Monitoring & Logs

### Render
- View logs: Render Dashboard → Your Service → Logs tab
- Monitor metrics: Check CPU, memory, and bandwidth usage

### Vercel
- View logs: Vercel Dashboard → Your Project → Deployments → Click deployment → View Function Logs
- Monitor analytics: Check visitor stats and performance metrics

## Costs

### Free Tier Limits

**Render Free Tier**:
- 750 hours/month of runtime
- Spins down after 15 minutes of inactivity
- Spins up automatically on request (causes ~30s delay)

**Vercel Free Tier**:
- Unlimited deployments
- 100GB bandwidth/month
- Serverless function execution included

### Upgrading

For production use with consistent performance:
- **Render**: Upgrade to Starter ($7/month) for always-on instance
- **Vercel**: Pro plan ($20/month) for advanced features

## Environment Variables Reference

### Frontend (.env.production)
```bash
NEXT_PUBLIC_API_BASE=https://your-backend.onrender.com/api
```

### Backend (Render)
```bash
PORT=8080
```

## Automatic Deployments

Both platforms support automatic deployments:

- **Vercel**: Auto-deploys on every push to `main` branch
- **Render**: Auto-deploys on every push to `main` branch

To disable auto-deploy, adjust settings in respective dashboards.

## Security Recommendations

1. **Environment Variables**: Never commit `.env` files with secrets
2. **CORS**: Restrict to specific domains in production
3. **API Keys**: Store sensitive keys in Render/Vercel environment variables
4. **HTTPS**: Both platforms provide free SSL certificates
5. **Rate Limiting**: Consider adding rate limiting to backend API

## Support

- Vercel Docs: https://vercel.com/docs
- Render Docs: https://render.com/docs
- Project Issues: https://github.com/YOUR_USERNAME/setu360/issues

---

**Deployment Complete!** 🎉

Your Setu360 application is now live and accessible worldwide.
