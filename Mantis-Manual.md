# Mantis 2.0 User Manual

Mantis is a free image generator for Windows by Onknight Studios. It is built on [SwarmUI](https://github.com/mcmonkeyprojects/SwarmUI) (MIT licence), with ComfyUI running underneath as the engine.

- [Getting started](#getting-started)
- [Top bar](#top-bar)
- [Generate tab](#generate-tab)
- [Edit tab](#edit-tab)
- [Finished tab](#finished-tab)
- [Utilities tab](#utilities-tab)
- [User and Server tabs](#user-and-server-tabs)
- [Support Mantis](#support-mantis)
- [Troubleshooting](#troubleshooting)

## Getting started

- **Start Mantis:** run **launch-windows.bat** (or the desktop shortcut) in your Mantis folder. Mantis opens in your browser.
- **Update Mantis:** close Mantis and its black window, run `git pull` in your Mantis folder, then start Mantis again. It rebuilds itself when it needs to.
- **Check your version:** it shows in the bottom-right corner of every page, for example **Mantis 2.0 · built on SwarmUI v0.9.8.4**.
- **Restart:** click **Restart** in the top bar. The page reloads by itself when Mantis is back.

## Top bar

The top bar sits in a gold frame in the top-right corner and stays the same on every tab. Every button in it lights up when you hover over it.

![The top bar](manual-images/top-bar.png)

| Button | What it does |
| --- | --- |
| **Generate** | Makes a picture with your current prompts and settings. |
| **▼** (beside Generate) | Opens extra generate options. |
| **×** (stop) | Stops the picture being made. It has a soft red fill when idle and pulses red like a heartbeat while generating. Right-click it for more stop options. |
| **RAM meter** | Shows how much of your computer's memory is in use. The small tick marks your limit. Click it to open the RAM Watchdog. |
| **Free Memory** | Clears the AI models out of memory so your PC can breathe again. |
| **Restart** | Restarts Mantis and ComfyUI. The page reloads by itself when it's back. |

**RAM Watchdog** (opens from the RAM meter):

![The RAM Watchdog panel](manual-images/ram-watchdog.png)

- **Warn me before generating if RAM is over my limit:** set the limit with the slider or the **−** and **+** buttons.
- **Emergency Stop:** stops a picture if memory sits at the danger level and doesn't move for the number of minutes you set. While memory keeps moving, the picture is left alone.
- **Ollama address** and **Unload Ollama now:** frees the memory that Ollama is holding, if you run it on the same PC.

If the graphics card crashes, a pop-up appears with a one-click **Restart**.

## Generate tab

The Generate tab has three parts: the Inputs panel on the left, the picture area in the middle, and the lists along the bottom.

### Inputs panel (left)

![Core Parameters in the Inputs panel](manual-images/inputs-core.png)

- **Prompts** sits at the very top. **Prompt** is what you want in the picture; **Negative Prompt** is what you don't want. The numbers beside each box count tokens.
- **Core Parameters:** **Images** (how many to make), **Seed** (-1 for random; the dice picks a new one, the arrows reuse the last), **Steps** and **CFG Scale**.
- **Resolution:** **Aspect Ratio**, **Width** and **Height**.
- **Display Advanced Options?** at the bottom shows the rest of the settings.
- **Filter parameters...** at the top finds any setting by name.
- The **arrow** at the top of the panel slides the whole panel away. Click it again to bring it back.

### Picture area (middle)

Your newest picture shows here, with a live percentage while it's being made. The buttons under it:

![The buttons under the picture](manual-images/picture-buttons.png)

| Button | What it does |
| --- | --- |
| **Use As Init** | Uses this picture as the starting image for the next one. |
| **Edit Image** | Opens the quick image editor for masking and inpainting. |
| **Star** | Marks the picture as a favourite in History. |
| **Reuse Parameters** | Loads the prompts and settings that made this picture. |
| **Print** | Sends the picture to your printing program. |
| **Send to Edit** | Opens the picture in the Edit tab. |
| **More** | Extra options, such as copying, downloading and deleting. |

The small pictures on the right are your recent batch. The **gear** at the top of the right side holds display options, such as **Auto Swap To Previews**.

### Bottom lists

The bar above the lists shows the current **Model** and **Current LoRAs** (with the strength of each; the **×** removes one). The tabs are **Models**, **VAEs**, **LoRAs**, **History**, **Tools** and **Presets**.

![The list bar](manual-images/list-bar.png)

- **☆ on each card:** click it to make that model or LoRA a favourite. It turns gold.
- **★ Favourites:** shows just your starred ones. Click it again to see everything. The Favourites view and the full list each remember their own card size.
- **⇚ arrow:** slides the folder tree (Root and its folders) away so the cards use the full width. **⇛** brings it back. Each list remembers its own choice.
- **Pictures and video / Pictures only / Video only:** shows only models that make that kind of thing. Models Mantis doesn't recognise always stay in view.
- **Cards / Small Cards / Thumbnails:** changes how the cards look.
- **↻** refreshes the list, **⇑** goes up a folder, **Depth** sets how many folder levels to show, and **Filter...** searches by name.
- **Sort** and **Reverse** change the order.
- The **☰** on a card opens its menu, such as editing its details or using it.
- The **⇩** arrow at the right of the bar folds the bottom area down for more picture room.

## Edit tab

The Edit tab is a full image editor (miniPaint) for touch-ups, so pictures no longer need to go out to another program.

![The Edit tab toolbar](manual-images/edit-toolbar.png)

| Button | What it does |
| --- | --- |
| **Save to Finished** | Asks for a name, then saves the finished piece to the Finished tab. Your original always stays safe in the raw output folder. |
| **Close Picture** | Clears the editor. It asks first. |
| **Before / After** | Shows a slider that wipes between the original and your edit. **Back to Editing** returns to the editor. |
| **Auto-sign** | When ticked, stamps your signature in the corner when you save. |
| **Set Signature...** | Picks the signature image used for auto-signing. |

Inside the editor:

- **Menus** along the top: File, Edit, View, Image, Layer, Effects, Tools and Help.
- **Tools** down the left: select, brush, pencil, eraser, fill, shapes, text, gradient, clone, crop, blur and more.
- **Panels** on the right: **Preview** with zoom, **Colors**, **Information**, **Layer details** and **Layers**.
- **Right-click** the picture for **Copy** and **Paste**. A pasted picture floats so you can place it, like in Paint Shop Pro. **Open File as Selection** brings in a picture from your PC the same way.

## Finished tab

The Finished tab is your gallery of finished pieces, sorted into folders by date and shown by the name you gave each one.

![The printing program box](manual-images/finished-bar.png)

- **Click a picture** to see it full size.
- **Printing program:** the app that **Print** opens. Type a program's path or a Windows Store app ID, then click **Save**. For Canon PRINT, the ID is `34791E63.CanonInkjetSmartConnect_6e5tt8cgb93ep!App`.
- **Printing:** click **Print**, and your printing app opens. In Canon PRINT, choose **Print Photo**, then press **Ctrl+V** to paste the picture's location.
- The list bar works like the Generate lists: **⇚** slides the folders away, and you can change the card size, refresh, filter and set the depth.

## Utilities tab

The Utilities tab has three parts: **Info**, **Civitai** and **Model Cleanup**.

### Civitai

Browse and download models and LoRAs from Civitai without leaving Mantis. It shows every model, whether you have it already or not.

![The Civitai search bar](manual-images/civitai-bar.png)

- **Checkpoints / LoRAs**, **All bases** and **Newest** pick the kind of model, the base model and the sort order. Mantis remembers your choices.
- Type in **Search Civitai...** and click **Search** (or press Enter).
- **Show paid models:** unticked shows free models only; ticked shows paid ones too, with an amber **PAID** tag.
- Each card has a **version picker**, a **Download** button that saves to the right folder, and **View on Civitai**.
- **Check for Updates** checks your downloaded models for newer versions. **Update** keeps a backup of the old one in Mantis_Backups, then downloads the new one. **Revert** puts the old one back.

### Model Cleanup

Model Cleanup shows how often you use each model and LoRA, so you can clear out the ones you don't.

![The Model Cleanup bar](manual-images/cleanup-bar.png)

- **All models** and **Least used first** filter and sort the list. **Refresh** reloads it.
- **Trash** moves a model to a hidden Trash folder. **Restore** brings it back.
- **Delete for good** sends it to the Windows Recycle Bin.

### Info

- **Reset Image Metadata** and **Reset Model Metadata** rebuild Mantis's records from your files, for example after you've moved files around yourself.
- **Scan Civitai For Metadata** fills in Civitai details (pictures, descriptions) for older models. Filter it by model type, date, what's missing, and file name.

## User and Server tabs

### User

- **User Info:** paste your **Civitai API key** here and click **Save**. Give the key a Buzz spend limit of zero on Civitai, since Mantis never spends Buzz. **Remove** deletes it.
- **User Settings:** your own preferences, such as the theme, language and where pictures are saved.
- **Parameter Configuration:** choose which settings show in the Inputs panel.
- **Generate Tab Layout:** rearrange the panels on the Generate tab.

### Server

- **Server Info:** CPU and RAM use, who's connected, and **Update and Restart Server**, **Free VRAM**, **Free System RAM**, **Shutdown Server** and **Restart Mantis**.
- **Backends:** the ComfyUI engine that makes the pictures.
- **Server Configuration:** server-wide settings, such as the models folder and port.
- **Users**, **Extensions** and **Logs:** accounts, add-ons, and the log to check when something goes wrong.

## Support Mantis

Mantis is free. If it saves you time or makes you smile, you can [buy me a coffee](https://buymeacoffee.com/onknightstudios) to help keep it growing. Thank you!

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Mantis won't start and says a file is "being used by another process" | Another copy is still running. Close every Mantis window, including the black one, then start Mantis again. |
| The page looks wrong after an update | Press **Ctrl+F5** to reload it fresh. |
| The Civitai tab is empty | Click **Search**, or switch to another tab and back. |
| The PC slows to a crawl while generating | Click **Free Memory**, and set a limit in the RAM Watchdog. Make fewer pictures at once. |
| The graphics card crashed | Click **Restart** in the pop-up or the top bar. |
| A model doesn't show in the list | Click **↻** to refresh, clear the **Filter**, or turn off **★ Favourites**. |
| Something else went wrong | Check **Server**, then **Logs**. |
