# WAKEFIT | SW Shop Floor

Tracks every solid wood piece from the first machine to the packing line, with a new QR label at each step.

## Overview

Full presentation: [Scan-to-Pack.pptx](Scan-to-Pack.pptx)

![A new QR at every machine](docs/images/slide-idea.jpg)
![The SW floor, live on one screen](docs/images/slide-live-floor.jpg)
![How a new QR protects](docs/images/slide-protection.jpg)
![Six example products](docs/images/slide-products.jpg)
![Compared with other ways of tracking](docs/images/slide-compare.jpg)
![Other furniture makers](docs/images/slide-others.jpg)

## Dashboard

| Live map | Orders |
| --- | --- |
| ![Live map](docs/images/dashboard-live-map.jpg) | ![Orders](docs/images/dashboard-orders.jpg) |
| **Machine screen** | **Wrong machine** |
| ![Machine screen](docs/images/dashboard-machine.jpg) | ![Wrong machine](docs/images/dashboard-wrong-machine.jpg) |
| **Packing line** | **Track one piece** |
| ![Packing line](docs/images/dashboard-packing.jpg) | ![Track](docs/images/dashboard-track.jpg) |

## Start

Double-click `start.cmd`. It opens http://localhost:4200. (Needs Node.js 24 or later.)
The first time, choose a PIN for the master admin. Forgot it? Run `node server/index.ts --reset-admin-pin`, then start again.

## See it work

1. **Live Map**, press **Start simulation**. Pieces leave the Wood Store on trolleys, go along the gangways to their machines, and end on the packing conveyor. Each order has its own colour (up to three; more are grey).
   **3D** is the hall with moving machines, **2D** is the flat drawing. A computer without a graphics card starts in 2D.
   Drag to turn, right button to move, wheel to zoom. Light on a machine: green works, yellow has pieces waiting, red has a problem.
2. Put the mouse on a machine for its photo. Click it for its pieces. Click a piece for its whole route and every scan; **Follow this piece** moves the camera with it.
3. **Problems** shows each stop with its reason and solution. The simulation makes mistakes on purpose: wrong machine, old label, forgotten scan, damaged piece.
4. To work on one machine yourself: click it, tick **I will work on this machine myself**, open its screen, tick **Practice** to see the QR codes.

**Clear demo** deletes only the demo orders. The simulation pauses one minute after the last admin screen is closed.

## How a piece moves

| Step | What the person does | What the app does |
| --- | --- | --- |
| Order | Admin: **Orders**, choose product and quantity | Makes the list of pieces, puts them on the list of their first machine |
| First machine | Prints labels for the pieces they make | Label 1: done so far, and the next machine |
| After the work | Sticks the label on, scans it | Piece is done here, on its way to the next machine |
| Next machine | Scans the label (IN) | Makes the **new label** |
| After the work | Sticks the new label on, scans it (OUT) | Old label stops working |
| Packing line | Scans the label | Counts it. All pieces there: **ORDER COMPLETE** |

- The label shows only what is done and the **next** machine, not the whole route.
- Label destroyed by the machine: no problem, the piece was scanned in and the new label replaces it.
- Label lost on the way: next machine, **Label lost**, prints it again.
- OUT scan forgotten: the next machine closes it, and it is listed under Problems.
- Piece lost or damaged: its labels are cancelled, a new piece goes on the list of its first machine, and the loss is counted for that area (**Track**).

## Who sees what

- **Master admin**: everything.
- **Machine**: only its own screen. Its PIN is on the **Machines** page; **New PIN** signs that machine out.

One browser holds one sign-in. To try two sign-ins on one computer, use a private window for the second.

## Labels

100 × 60 mm, one per page. Choose the label printer in the print window. With **Print new labels at once** the print window opens by itself; start Chrome with `--kiosk-printing` to print without a window.

## Products

Six example products are in `server/products.json`, read from the tab "Ideal format" of the Universal Cutlist:

    node tools/products.ts "Universal Cutlist SW updated.xlsx"          the 6 examples
    node tools/products.ts "Universal Cutlist SW updated.xlsx" --all    all products it can read fully

Restart the app after that. Machine names and codes are in `server/stations.ts`.

Not known yet: what the code `PM...` (like `PM30X30_S15`) means, and where the Hand Saw stands (dashed box on the map).
The cutlist writes "Band Saw", but the machine is the (Selco) **Beam Saw**. The app reads both and always shows Beam Saw. Older data is renamed at the first start.
Sanding and spraying are on the drawing but not in the machine sequence of the cutlist, so they are not steps here.

## Machine photos

They are in `web/public/machines`, one per machine (`KDT.jpg`, `BEAM.jpg`, ...). To use your own photo, replace the file under the same name and start the app again.
Photos marked **Sample photo** are free pictures of a similar machine, not of the machine in the shop. Sources and licences: `CREDITS.txt` in the same folder. To remove the mark, add the machine to `OWN` in `web/src/map/PhotoCard.tsx`.

## Pictures of components and products

Every component has a realistic picture and a black and white drawing, and every example product too. They are in `web/public/parts/<product>/`: `1-1a.jpg` and `1-1a.svg`, `product.jpg` and `product.svg`.

- Mouse on a small picture: a larger one. Click: large, with the drawing and its sizes.
- After a scan, the machine screen shows what was scanned, also when the scan is stopped. The person compares it with the piece in the hand.

The computer makes them from the cutlist (size, material, name, machine codes). They are not photos. The sizes are right; what the cutlist does not say is assumed: how a leg tapers, the curves of the coffee table and the bed, where holes and slots are, knobs, cushions and mattress. `C12` is drawn as a 12 mm chamfer, `R12` as a 12 mm rounding, `CR140` as corner blocks of 140 mm.

To use your own photo, replace the `.jpg` under the same name and start the app again. To remove the mark **Sample picture**, add its name to `OWN` in `web/src/Pictures.tsx`.
After adding products: `node tools/pictures.ts` makes the pictures that are missing (needs Chrome or Edge). `node tools/pictures.ts Unis` makes those of one product again, also over your own photos. How a whole product is put together is described in `tools/pictures/models.ts`; a product that is not there has pictures of its components only.

## Batch Packing

The earlier scan-to-pack for batch stickers (SW Auto Expander Excel): scan the JO, scan its pieces, box complete.
Rules from the SW Tracker handover: scans are never deleted (**Undo** only cancels), and uploading the Excel again keeps all scans.

## Online version (Vercel)

Vercel builds it from GitHub on every push (`vercel.json`, `npm run build:online`). It is the same app: the server and its database run inside the browser (`online/`).

- Orders and scans are kept in that browser only. Tabs of one browser share them; other computers do not see them. For the shop floor, run `start.cmd` on one computer.
- Each new browser chooses its own admin PIN.
- Check it: `npm run build:online`, then `node tests/online.ts`.

## Good to know

- Data is in `data/packing.db`. Copy this file to back up.
- The app opens only on this computer. To use it from the machine areas, it must run on a computer in the network with `HOST=0.0.0.0`. Ask IT first: the connection is not encrypted.
- It works without internet.
- Checks: `npm test`, `npm run test:ui`, `npm run typecheck`.
- `ew-version.zip` is the version with the EW (wardrobe and bed) screens. `old-version.zip` is older.
