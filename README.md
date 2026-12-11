# KATUP — Kendali Antrean Titik Urai Kemacetan Perkotaan

We are Group 03 from Software Engineering 01 in Computer Engineering at Universitas Indonesia, and we built KATUP to compare fixed and adaptive traffic lights on a simulated network with six intersections and a road that narrows from two lanes to one.

- [Web demo](https://katup.pages.dev/)
- [Final report](KATUP_Report.pdf)
- [Test results](KATUP_Testing_Results.pdf)
- [MoU with a driver representative](MoU_KATUP.pdf)
- [User manual](KATUP_User_Manual.pdf)

## Team roles

| Member | Role |
| --- | --- |
| Muhamad Rifqi Fadil Itsnain | SUMO network, simulation setup, TraCI connection, Jira and the report |
| Muhammad Hashif Jade | Observation Agent and Valve Agent |
| Zulfahmi Fajri | Route Agent, virtual VMS, dashboard, integration and testing |

## How it works

Python reads SUMO data through TraCI every simulation second, and the Observation Agent flags a risk when the queue before the bottleneck reaches 55% of the road segment or the queue on the west approach reaches 180 m.

The status returns to adaptive after the queue before the bottleneck stays below 20% and the west approach queue stays below 70 m for 15 simulation seconds in a row.

The Valve Agent keeps green lights on for at least 10 seconds on the west approach and 12 seconds for north and south traffic, while keeping the yellow and all-red phases.

The Route Agent checks three possible routes before J1 based on available space and travel time, then marks the vehicles it sends along a different route.

FastAPI sends live updates to the dashboard through WebSocket.

## Test results

We ran Baseline and KATUP in SUMO version `1.18.0` with four seeds (42, 101, 2024 and 777), and each run lasted 1,800 seconds with 1,590 vehicles scheduled and a steady flow of 1,500 vehicles per hour on the main road.

| Average across four seeds | Baseline | KATUP |
| --- | ---: | ---: |
| Completed trips | 850.25 | 1,356 |
| Waiting time for completed trips | 60.00 s | 29.24 s |
| Travel time for completed trips | 219.80 s | 161.06 s |
| Total vehicle-hours | 194.38 h | 86.02 h |
| Queue spillback | 709.5 s | 0 s |
| Time J1 was blocked | 418.5 s | 0 s |

We recorded no collisions or teleports in the eight runs for this scenario, and total vehicle-hours include time spent in the network and time spent waiting to enter.

The dashboard shows the seed 42 pair with 847 completed trips in Baseline and 1,361 in KATUP, while the table and Chapter 5 use the average of all four seeds from the [full test results](docs/testing/sumo-four-seeds.json).

## Run locally

Install Eclipse SUMO and Python 3 with TraCI, then use these commands on Ubuntu or set `SUMO_HOME` to match your installation and use a desktop with a graphical session for SUMO-GUI.

```bash
export SUMO_HOME=/usr/share/sumo
python3 katup_controller.py
python3 katup_controller.py baseline
python3 katup_controller.py --nogui
python3 tests/evaluate_scenarios.py --seeds 42 101 2024 777 --output out_eval
```

## Repository layout

| Location | Contents |
| --- | --- |
| [`katup_controller.py`](katup_controller.py) | TraCI loop and the three agents |
| [`katup_scenario.py`](katup_scenario.py) and [`scenarios/galian_berat/`](scenarios/galian_berat/) | Scenario setup, SUMO network, vehicle flows and detectors |
| [`progress_tahapan/`](progress_tahapan/) | Archive of the first five stages of the project |
| [`tests/evaluate_scenarios.py`](tests/evaluate_scenarios.py) | Tests that run Baseline and KATUP with the same seeds |
| [`deploy/`](deploy/) | FastAPI backend, simulation runner, dashboard and deployment scripts |

## Run the web preview

Install the packages in [`deploy/public-requirements.txt`](deploy/public-requirements.txt), then run `bash deploy/new-preview.sh` from the repository root with `KATUP_PYTHON` set to the Python that has those packages.

The preview opens at `http://127.0.0.1:19020`, and you can set `KATUP_PORT` if that port is already in use.

To build the Cloudflare Pages bundle, run `python3 deploy/build-pages-zip.py --api-base URL_BACKEND_HTTPS` with the active backend URL in place of `URL_BACKEND_HTTPS`.

The existing deployment workflow uses the `deploy/katup-vps` branch.
