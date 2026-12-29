# Setup guide: Windows 11, VS Code and MongoDB Atlas

Follow the steps in order. Commands go in a **PowerShell terminal inside VS Code**, in the `backend` folder, unless a step says otherwise. Menu names on websites can change slightly.

If you already installed the packages and created `.env` with an earlier ZIP, copy that `backend\.env` file into the new `backend` folder and continue from step 4.

## 1. Install the software

| Software | Where | Notes |
| --- | --- | --- |
| Node.js 26 LTS | nodejs.org | Windows installer, default options. It includes npm. |
| Visual Studio Code | code.visualstudio.com | Default options. |
| Postman | postman.com/downloads | Only needed for API testing. |
| Edge or Chrome | already installed or google.com/chrome | |

Close and reopen VS Code after installing Node.js, then check in any PowerShell window:

```powershell
node -v
npm -v
```

- **Expected:** two version numbers, for example `v26.15.1` and `11.21.3`.
- **What it does:** confirms Windows can find Node.js and npm.
- **"node is not recognized":** restart the computer, then reinstall Node.js if it still fails.
- **"running scripts is disabled on this system"** (on any `npm` command): run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, answer `Y`, and try again.

## 2. Open the project in VS Code

1. Right-click the ZIP, choose **Extract All**, and pick a simple folder such as `Documents`.
2. In VS Code choose **File > Open Folder** and select the `fixit-pakistan` folder (the one containing `backend` and `frontend`).
3. Choose **Terminal > New Terminal**, then:

```powershell
cd backend
```

- **Expected:** the prompt ends in `\fixit-pakistan\backend>`.
- **What it does:** moves into the folder that holds `package.json`.
- **"Cannot find path":** run `ls` to see where you are. You may have opened the outer folder.

## 3. About initialising the backend

The backend is already initialised: `package.json` lists everything it needs. Do **not** run `npm init`, which could overwrite it.

## 4. Install the packages

```powershell
npm install
```

- **Expected:** `added 107 packages` (the number may differ) and `found 0 vulnerabilities`.
- **What it does:** downloads the libraries into `node_modules`.
- **"Could not read package.json" / ENOENT:** you are not in `backend`. Run `cd backend`.
- **ETIMEDOUT or ENOTFOUND:** check your internet connection and try again.
- A notice about a newer npm version is harmless.

## 5. Create a MongoDB Atlas account

Go to mongodb.com/atlas, choose the sign-up option, and verify your e-mail. No payment card is needed for the free tier.

## 6. Create a cluster

1. Choose **Create** (a cluster) and pick the **Free** option.
2. Keep the default provider and choose a region near you (for Pakistan, Mumbai or a Middle East region if offered).
3. Name it, for example `fixit`, and create it. Wait until it is ready.

## 7. Database user and network access

**Database user** (this is not your Atlas login): open **Security > Database & Network Access > Database Users**, then add a new user.

- Authentication: password. Use **Autogenerate** or a long password of letters and numbers only.
- Privileges: **Read and write to any database** (needed because the automated tests use separate test databases).

**Network access:** on the **IP Access List** tab choose **Add IP Address > Add Current IP Address**.

Avoid **Allow access from anywhere** (`0.0.0.0/0`): it lets anyone on the internet try your password. Your IP can change when you switch Wi-Fi or restart your router; add the new one when that happens.

## 8. Get the connection string

Open **Database > Clusters**, choose **Connect** on your cluster, then **Drivers** (Node.js). Copy the string. It looks like:

```
mongodb+srv://fixituser:<db_password>@fixit.abc12.mongodb.net/?appName=fixit
```

Make two edits:

1. Replace `<db_password>`, including the `<` and `>`, with the database user's password.
2. Type `fixit` between `.net/` and `?`. This names your database.

```
mongodb+srv://fixituser:YourPassword@fixit.abc12.mongodb.net/fixit?appName=fixit
```

If your password has characters such as `@ : / # ?`, either change it or encode it (`@` becomes `%40`).

## 9. Create `.env`

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
notepad .env
```

- **What it does:** creates your private settings file (without overwriting one you have), prints a random secret, and opens the file.
- **Expected:** one line of 96 characters, then Notepad.

Fill in these two lines, with no quotes and no spaces around `=`, then save:

```
MONGODB_URI=your connection string from step 8
JWT_SECRET=the 96 characters you just generated
```

Leave the other lines as they are. Never share `.env` or upload it to GitHub; `.gitignore` already excludes it.

## 10. Load the demo data

```powershell
npm run seed
```

- **Expected** (may take a minute or two against Atlas):

```
Demo data ready: 31 providers, 268 reviews, 8 bookings, 3 accounts.
Sign in: admin@fixit.demo / Admin@123, customer@fixit.demo / Customer@123, provider@fixit.demo / Provider@123
```

- **What it does:** adds categories, providers, reviews and sample activity. Running it again does not duplicate them.
- **To start again from clean demo data:** `npm run seed -- --reset --yes`. This **erases every record** in that database.

## 11. Start the server

```powershell
npm start
```

- **Expected:** `MongoDB connected. FixIt Pakistan running at http://localhost:5000`
- **What it does:** connects to Atlas and serves both the website and the API.
- Keep this terminal open. Press `Ctrl+C` to stop. Open a second terminal (the `+` button) for other commands.
- While changing code, `npm run dev` restarts the server automatically.

## 12 and 13. Open the frontend and connect it

Open **http://localhost:5000** in the browser. There is no separate frontend server and nothing to configure: the page calls the API at the same address. Do not double-click `index.html` or use Live Server. The page needs internet access for Bootstrap, the icons and Chart.js.

Check the API at http://localhost:5000/api/v1/health. **Expected:** `{"status":"ok","database":"connected"}`.

## 14. Test the API with Postman

1. Keep the server running.
2. In Postman choose **Import** and select `postman\FixIt-Pakistan.postman_collection.json`.
3. Open the collection, choose **Run**, keep the order, and start.

Every request except the manual password reset should pass. Details are in `TESTING.md`; all endpoints are described in `API.md`. The run creates test accounts, so reset the demo data afterwards if you want it clean.

## 15. Test the complete workflow

Use two different browser windows (one normal, one InPrivate) so two people can stay signed in.

1. **Visitor:** search for "electric", apply a city filter, and compare three professionals.
2. **New provider:** choose **Become a Provider** and finish the three steps. The status is Pending.
3. **Admin:** Provider Verification > **Approve** the new application.
4. **Customer:** find **Muhammad Ali** and choose **Book now**. Pick a weekday (he does not work Sundays) and **Easypaisa Demo**.
5. **Customer:** My Bookings > **Pay now**, tick "simulate failure", pay, then **Retry payment**.
6. **Provider:** Booking Requests > **Accept**, **Start job**, **Mark completed**.
7. **Customer:** **Review** with the sub-scores, open the **Receipt**, then **Request refund**.
8. **Customer:** Complaints > submit a complaint.
9. **Admin:** Payments & Refunds > **Approve** the refund; Complaints > update it; Review Moderation > **Hide** and **Restore**.
10. **Provider:** Earnings & Payouts > **Request demo payout**.
11. **Admin:** Payout Requests > **Approve**; Reports > **Export CSV**.
12. **Customer:** reload the page. You should still be signed in.

## Optional: run the automated tests

Open a second terminal in `backend`. The tests **erase** the databases they use, so the name must contain `test`. Use your connection string with `fixit_test` as the database:

```powershell
$env:TEST_MONGODB_URI="mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/fixit_test?appName=fixit"
npm test
Remove-Item Env:TEST_MONGODB_URI
```

- **Expected:** `pass 39` and `fail 0`. It is slower against Atlas than on a local database.
- **Connection errors to 127.0.0.1:** the variable was not set in this terminal.

## Common errors

| Message | Cause and fix |
| --- | --- |
| `Configuration error in backend/.env` | The listed setting is missing or wrong. Edit `.env`, save, and run again. |
| `bad auth : authentication failed` | Wrong database user or password in the string. Reset the password under Database Users. |
| `Could not connect to any servers in your MongoDB Atlas cluster` | Your IP is not on the IP Access List, or the network blocks port 27017. Add your IP, or try a mobile hotspot. |
| `querySrv ECONNREFUSED` or `ENOTFOUND` | DNS problem. Check the cluster address; try setting Windows DNS to `8.8.8.8`, or another network. |
| `Port 5000 is already in use` | Another server is running. Close it, or set `PORT=5001` **and** `APP_URL=http://localhost:5001` in `.env`. |
| `Too many attempts` | Ten failed sign-ins in 15 minutes. Wait, or restart the server. |
| Page loads without styling | No internet connection for the Bootstrap CDN. |
| "Forgot password" sends no e-mail | Expected. Copy the link printed in the server terminal. |
