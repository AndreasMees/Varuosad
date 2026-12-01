# Task List

A small browser based task list connected to the course TodoAPI at <https://demo2.z-bit.ee/>.

## Run

Open a terminal in this folder and start a local web server:

```powershell
py -m http.server 5500
```

Open <http://localhost:5500> in your browser. Keep the terminal open while using the app. Press `Ctrl+C` to stop the server.

## Use

- Select **Log in** to sign in with an existing account.
- Select **Register** to create an account. A token is returned by the API and saved in this browser's local storage.
- Select **Add Task** to create a task. Edit its title in the text field, tick the checkbox to mark it done, or use the trash button to delete it.
- Select **Log out** to remove the saved token from this browser.

The app uses only `index.html`, `style.css`, and `main.js`; no packages or build step are needed.
