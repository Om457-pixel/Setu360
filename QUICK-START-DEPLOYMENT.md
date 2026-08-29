# 🚀 Quick Start: Deploy Setu360 to Production

**Time required**: 15-20 minutes  
**Cost**: $0 (using free tiers)

## TL;DR

1. Push code to GitHub
2. Deploy backend to Render (auto-detects `render.yaml`)
3. Deploy frontend to Vercel (set `NEXT_PUBLIC_API_BASE` env var)
4. Done! Your app is live.

---

## Step-by-Step Instructions

### 1️⃣ Push to GitHub (5 minutes)

```powershell
# Run the deployment helper
.\deploy.ps1
```

Or manually:

```powershell
# Initialize git (if not already done)
git init
git add .
git commit -m "Deploy: Setu360 ready for production"

# Create a new repository on GitHub: https://github.com/new
# Then link and push:
git remote add origin https://github.com/YOUR_USERNAME/setu360.git
git branch -M main
git push -u origin main
```

### 2️⃣ Deploy Backend to Render (5 minutes)

1. **Go to**: https://dashboard.render.com/
2. **Sign up/Login** with GitHub
3. Click **"New +"** → **"Blueprint"**
4. **Select your repository**: Choose `setu360`
5. Render will detect `render.yaml` automatically
6. Click **"Apply"**
7. **Wait for deployment** (5-10 minutes)
8. **Copy your backend URL**: e.g., `https://setu360-backend.onrender.com`

✅ Test it: Visit `https://your-backend-url.onrender.com/api/health`

You should see JSON with `"status": "ok"`

### 3️⃣ Deploy Frontend to Vercel (5 minutes)

1. **Go to**: https://vercel.com/new
2. **Sign up/Login** with GitHub
3. Click **"Import Project"**
4. **Select your repository**: Choose `setu360`
5. **Configure**:
   - Framework: Next.js (auto-detected)
   - Root Directory: **`frontend`** ⚠️ Important!
   - Build Command: `npm run build` (auto)
   - Output Directory: `.next` (auto)
6. **Add Environment Variable**:
   - Name: `NEXT_PUBLIC_API_BASE`
   - Value: `https://YOUR-BACKEND-URL.onrender.com/api`
   - (Replace with your actual Render backend URL from Step 2)
7. Click **"Deploy"**
8. **Wait for deployment** (3-5 minutes)

✅ Your app is live at: `https://your-project.vercel.app`

---

## ✨ You're Done!

Your Setu360 application is now live and accessible worldwide.

**Frontend URL**: `https://your-project.vercel.app`  
**Backend API**: `https://setu360-backend.onrender.com/api`

---

## 🔧 Update Backend URL (if needed)

If you need to change the backend URL later:

1. Go to **Vercel Dashboard** → Your Project
2. **Settings** → **Environment Variables**
3. Edit `NEXT_PUBLIC_API_BASE`
4. Vercel will **auto-redeploy**

Or update locally:

```powershell
# Edit frontend/.env.production with your actual backend URL
# Then commit and push
git add frontend/.env.production
git commit -m "Update production API URL"
git push
```

---

## 📊 Monitor Your Deployment

### Render Dashboard
- **Logs**: View real-time backend logs
- **Metrics**: CPU, memory, bandwidth usage
- **URL**: https://dashboard.render.com

### Vercel Dashboard
- **Deployments**: View deployment history and logs
- **Analytics**: Monitor visitor traffic and performance
- **URL**: https://vercel.com/dashboard

---

## ⚠️ Important Notes

### Free Tier Limitations

**Render Free Tier**:
- Backend **spins down** after 15 minutes of inactivity
- First request after spin-down takes ~30 seconds to wake up
- **750 hours/month** of runtime

**Solution**: Upgrade to Render Starter ($7/month) for always-on instance

**Vercel Free Tier**:
- 100GB bandwidth/month
- No cold starts for frontend
- Unlimited deployments

### Cold Starts

If your backend hasn't been accessed in 15 minutes (Render free tier), the first API call will be slow (~30s). Subsequent requests will be fast.

---

## 🐛 Troubleshooting

### Backend Issues

**"Health check failed"**
```powershell
# Check logs in Render Dashboard
# Ensure PORT=8080 is set in environment variables
```

**"Build failed"**
```powershell
# Check Render build logs
# Verify go.mod and go.sum are committed
```

### Frontend Issues

**"Can't connect to backend"**
```powershell
# Verify NEXT_PUBLIC_API_BASE is set correctly
# Check browser console for exact error
# Ensure backend URL includes /api path
```

**"Build failed on Vercel"**
```powershell
# Check Vercel deployment logs
# Ensure Root Directory is set to "frontend"
# Verify all dependencies are in package.json
```

### CORS Errors

Your backend already has CORS configured to allow all origins. If you see CORS errors:

1. Check that API requests use the correct URL
2. Verify backend is running (check health endpoint)
3. Check browser console for exact error message

---

## 🎯 Next Steps

### Custom Domains (Optional)

**Vercel**:
1. Settings → Domains → Add Domain
2. Update DNS records as instructed

**Render**:
1. Service Settings → Custom Domain
2. Add CNAME pointing to Render

### Environment Variables

Add more environment variables as needed:

**Backend (Render)**:
```bash
PORT=8080
# Add API keys, database URLs, etc.
```

**Frontend (Vercel)**:
```bash
NEXT_PUBLIC_API_BASE=https://your-backend.onrender.com/api
# Add other public environment variables
```

---

## 📚 Full Documentation

For detailed information, see [DEPLOYMENT.md](DEPLOYMENT.md)

---

## 🆘 Need Help?

- **Render Docs**: https://render.com/docs
- **Vercel Docs**: https://vercel.com/docs
- **Next.js Docs**: https://nextjs.org/docs
- **Project Issues**: https://github.com/YOUR_USERNAME/setu360/issues

---

**Congratulations! Your Setu360 app is deployed!** 🎉
