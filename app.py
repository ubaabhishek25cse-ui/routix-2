import math
import time
from typing import Dict, List, Tuple

import pandas as pd
import plotly.graph_objects as go
import streamlit as st
from ortools.constraint_solver import pywrapcp, routing_enums_pb2

# ---------------------------------------------------------------------------
# Page Config & Minimal Professional Styling
# ---------------------------------------------------------------------------
st.set_page_config(
    page_title="ROUTIX – Multi-Depot Routing MVP",
    page_icon="🚚",
    layout="wide",
    initial_sidebar_state="expanded",
)

st.markdown(
    """
    <style>
        .routix-header {
            padding: 1rem 1.4rem;
            border-radius: 12px;
            background: linear-gradient(120deg, #0f172a 0%, #1e3a8a 60%, #0284c7 100%);
            color: #ffffff;
            margin-bottom: 1rem;
        }
        .routix-header h1 {
            margin: 0;
            font-size: 1.9rem;
            font-weight: 800;
            letter-spacing: 0.04em;
        }
        .routix-header p {
            margin: 0.25rem 0 0 0;
            font-size: 0.95rem;
            opacity: 0.9;
        }
        .routix-badge {
            display: inline-block;
            margin-top: 0.55rem;
            margin-right: 0.4rem;
            padding: 0.18rem 0.6rem;
            border-radius: 999px;
            font-size: 0.75rem;
            font-weight: 600;
            background: rgba(255, 255, 255, 0.18);
            border: 1px solid rgba(255, 255, 255, 0.28);
            color: #f8fafc;
        }
        div[data-testid="stMetric"] {
            background-color: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            padding: 0.75rem 0.95rem;
        }
    </style>
    """,
    unsafe_allow_html=True,
)

ROUTE_COLORS = [
    "#2563eb",  # Royal Blue
    "#ea580c",  # Burnt Orange
    "#059669",  # Emerald
    "#7c3aed",  # Violet
    "#dc2626",  # Crimson
    "#0891b2",  # Cyan
    "#ca8a04",  # Amber
    "#db2777",  # Pink
]

SOLVER_STATUS_LABELS = {
    0: "ROUTING_NOT_SOLVED",
    1: "ROUTING_SUCCESS",
    2: "ROUTING_PARTIAL_SUCCESS_LOCAL_OPTIMUM_NOT_REACHED",
    3: "ROUTING_FAIL",
    4: "ROUTING_FAIL_TIMEOUT",
    5: "ROUTING_INVALID",
    6: "ROUTING_INFEASIBLE",
    7: "ROUTING_OPTIMAL",
}

# ---------------------------------------------------------------------------
# Synthetic Sample Data (Bengaluru metro area)
# ---------------------------------------------------------------------------
def get_default_depots() -> pd.DataFrame:
    return pd.DataFrame(
        [
            {"depot_id": "D1", "name": "North Hub (Hebbal)", "lat": 13.0358, "lon": 77.5970},
            {"depot_id": "D2", "name": "South Hub (HSR)", "lat": 12.9121, "lon": 77.6446},
        ]
    )


def get_default_customers() -> pd.DataFrame:
    return pd.DataFrame(
        [
            {"customer_id": "C1", "name": "Yelahanka New Town", "lat": 13.0650, "lon": 77.5780, "demand": 12},
            {"customer_id": "C2", "name": "Manyata Tech Park", "lat": 13.0465, "lon": 77.6215, "demand": 10},
            {"customer_id": "C3", "name": "Malleshwaram", "lat": 13.0068, "lon": 77.5695, "demand": 11},
            {"customer_id": "C4", "name": "Frazer Town", "lat": 12.9975, "lon": 77.6140, "demand": 8},
            {"customer_id": "C5", "name": "Indiranagar", "lat": 12.9784, "lon": 77.6408, "demand": 9},
            {"customer_id": "C6", "name": "Rajajinagar", "lat": 12.9810, "lon": 77.5540, "demand": 10},
            {"customer_id": "C7", "name": "Koramangala", "lat": 12.9352, "lon": 77.6245, "demand": 7},
            {"customer_id": "C8", "name": "Jayanagar", "lat": 12.9299, "lon": 77.5838, "demand": 9},
            {"customer_id": "C9", "name": "BTM Layout", "lat": 12.9166, "lon": 77.6101, "demand": 8},
            {"customer_id": "C10", "name": "Bellandur", "lat": 12.9255, "lon": 77.6762, "demand": 11},
        ]
    )


def get_default_vehicles() -> pd.DataFrame:
    return pd.DataFrame(
        [
            {"vehicle_id": "V1", "depot_id": "D1", "capacity": 28},
            {"vehicle_id": "V2", "depot_id": "D1", "capacity": 28},
            {"vehicle_id": "V3", "depot_id": "D2", "capacity": 30},
            {"vehicle_id": "V4", "depot_id": "D2", "capacity": 30},
        ]
    )


# ---------------------------------------------------------------------------
# Distance & Optimization Engine (Google OR-Tools Multi-Depot CVRP)
# ---------------------------------------------------------------------------
def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two (lat, lon) points in kilometers."""
    r = 6371.0088
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    )
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def build_distance_matrix_m(coords: List[Tuple[float, float]]) -> Tuple[List[List[int]], List[List[float]]]:
    """Return (integer meters matrix for OR-Tools, float km matrix for reporting)."""
    n = len(coords)
    dist_km = [[0.0] * n for _ in range(n)]
    dist_m = [[0] * n for _ in range(n)]
    for i in range(n):
        lat1, lon1 = coords[i]
        for j in range(i + 1, n):
            lat2, lon2 = coords[j]
            km = haversine_km(lat1, lon1, lat2, lon2)
            m = int(round(km * 1000.0))
            dist_km[i][j] = dist_km[j][i] = km
            dist_m[i][j] = dist_m[j][i] = m
    return dist_m, dist_km


def solve_multi_depot_cvrp(
    depots_df: pd.DataFrame,
    customers_df: pd.DataFrame,
    vehicles_df: pd.DataFrame,
    time_limit_sec: int = 5,
) -> Dict:
    """Solve Multi-Depot Capacitated Vehicle Routing Problem with OR-Tools."""
    depots = depots_df.reset_index(drop=True)
    customers = customers_df.reset_index(drop=True)
    vehicles = vehicles_df.reset_index(drop=True)

    # Validation
    if depots.empty or customers.empty or vehicles.empty:
        return {"ok": False, "error": "Depots, customers, and vehicles tables must not be empty."}

    if depots[["depot_id", "lat", "lon"]].isna().any().any():
        return {"ok": False, "error": "Depot ID and coordinates must not be empty."}

    if customers[["customer_id", "lat", "lon", "demand"]].isna().any().any():
        return {"ok": False, "error": "Customer ID, coordinates, and demands must not be empty."}

    if vehicles[["vehicle_id", "depot_id", "capacity"]].isna().any().any():
        return {"ok": False, "error": "Vehicle ID, assigned depot, and capacities must not be empty."}

    for df, col in ((depots, "depot_id"), (customers, "customer_id"), (vehicles, "vehicle_id")):
        if df[col].duplicated().any():
            return {"ok": False, "error": f"Duplicate values found in '{col}'. Each ID must be unique."}

    for df in (depots, customers):
        if not (df["lat"].between(-90, 90).all() and df["lon"].between(-180, 180).all()):
            return {"ok": False, "error": "Latitude must be -90 to 90 and longitude -180 to 180."}

    if (customers["demand"] < 0).any():
        return {"ok": False, "error": "Customer demands must be non-negative."}

    if (vehicles["capacity"] <= 0).any():
        return {"ok": False, "error": "Vehicle capacities must be greater than zero."}

    depot_id_to_node = {row["depot_id"]: idx for idx, row in depots.iterrows()}
    invalid_depots = set(vehicles["depot_id"]) - set(depot_id_to_node.keys())
    if invalid_depots:
        return {
            "ok": False,
            "error": f"Vehicles reference unknown depot IDs: {sorted(invalid_depots)}",
        }

    total_demand = int(customers["demand"].sum())
    total_capacity = int(vehicles["capacity"].sum())
    if total_demand > total_capacity:
        return {
            "ok": False,
            "error": (
                f"Total demand ({total_demand}) exceeds total fleet capacity ({total_capacity}). "
                "Increase vehicle capacity or reduce customer demand."
            ),
        }

    max_demand = int(customers["demand"].max())
    max_capacity = int(vehicles["capacity"].max())
    if max_demand > max_capacity:
        return {
            "ok": False,
            "error": (
                f"Largest single customer demand ({max_demand}) exceeds largest vehicle capacity ({max_capacity})."
            ),
        }

    # Build combined node list: [depots..., customers...]
    num_depots = len(depots)
    coords: List[Tuple[float, float]] = [
        (float(r["lat"]), float(r["lon"])) for _, r in depots.iterrows()
    ] + [
        (float(r["lat"]), float(r["lon"])) for _, r in customers.iterrows()
    ]
    demands: List[int] = [0] * num_depots + [int(round(r["demand"])) for _, r in customers.iterrows()]

    starts = [depot_id_to_node[r["depot_id"]] for _, r in vehicles.iterrows()]
    ends = list(starts)  # Each vehicle starts and finishes at its assigned depot
    capacities = [int(round(r["capacity"])) for _, r in vehicles.iterrows()]

    dist_m, dist_km = build_distance_matrix_m(coords)

    # Create OR-Tools routing index manager & model
    manager = pywrapcp.RoutingIndexManager(len(coords), len(vehicles), starts, ends)
    routing = pywrapcp.RoutingModel(manager)

    def distance_callback(from_index: int, to_index: int) -> int:
        from_node = manager.IndexToNode(from_index)
        to_node = manager.IndexToNode(to_index)
        return dist_m[from_node][to_node]

    transit_cb_idx = routing.RegisterTransitCallback(distance_callback)
    routing.SetArcCostEvaluatorOfAllVehicles(transit_cb_idx)

    def demand_callback(from_index: int) -> int:
        from_node = manager.IndexToNode(from_index)
        return demands[from_node]

    demand_cb_idx = routing.RegisterUnaryTransitCallback(demand_callback)
    routing.AddDimensionWithVehicleCapacity(
        demand_cb_idx,
        0,  # no slack
        capacities,
        True,  # start cumul to zero
        "Capacity",
    )

    search_params = pywrapcp.DefaultRoutingSearchParameters()
    search_params.first_solution_strategy = (
        routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    )
    search_params.local_search_metaheuristic = (
        routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    )
    search_params.time_limit.FromSeconds(int(time_limit_sec))

    t0 = time.perf_counter()
    solution = routing.SolveWithParameters(search_params)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0

    status_code = routing.status()
    status_name = SOLVER_STATUS_LABELS.get(status_code, f"STATUS_{status_code}")

    if solution is None:
        return {
            "ok": False,
            "error": (
                f"OR-Tools could not find a feasible solution (status: {status_name}). "
                "Try checking vehicle capacities against customer demands."
            ),
        }

    # Extract routes & exact metrics
    routes = []
    customer_assignments = {}
    total_distance_km = 0.0
    total_load_served = 0
    used_capacity = 0

    for v_idx in range(len(vehicles)):
        v_row = vehicles.iloc[v_idx]
        v_id = str(v_row["vehicle_id"])
        d_id = str(v_row["depot_id"])
        cap = int(round(v_row["capacity"]))
        color = ROUTE_COLORS[v_idx % len(ROUTE_COLORS)]

        index = routing.Start(v_idx)
        node_sequence: List[int] = []
        stop_labels: List[str] = []
        customer_stops: List[Dict] = []
        route_dist_km = 0.0
        route_load = 0

        seq_num = 0
        while not routing.IsEnd(index):
            node = manager.IndexToNode(index)
            node_sequence.append(node)
            if node < num_depots:
                stop_labels.append(str(depots.iloc[node]["depot_id"]))
            else:
                c_idx = node - num_depots
                c_row = customers.iloc[c_idx]
                c_id = str(c_row["customer_id"])
                c_demand = int(round(c_row["demand"]))
                seq_num += 1
                route_load += c_demand
                stop_labels.append(f"{c_id} (#{seq_num})")
                stop_info = {
                    "sequence": seq_num,
                    "customer_id": c_id,
                    "name": str(c_row["name"]),
                    "demand": c_demand,
                    "lat": float(c_row["lat"]),
                    "lon": float(c_row["lon"]),
                    "vehicle_id": v_id,
                    "depot_id": d_id,
                    "color": color,
                }
                customer_stops.append(stop_info)
                customer_assignments[c_id] = stop_info

            next_index = solution.Value(routing.NextVar(index))
            next_node = manager.IndexToNode(next_index)
            route_dist_km += dist_km[node][next_node]
            index = next_index

        # Append ending depot
        end_node = manager.IndexToNode(index)
        node_sequence.append(end_node)
        stop_labels.append(str(depots.iloc[end_node]["depot_id"]))

        is_used = len(customer_stops) > 0
        if is_used:
            total_distance_km += route_dist_km
            total_load_served += route_load
            used_capacity += cap

        routes.append(
            {
                "vehicle_id": v_id,
                "depot_id": d_id,
                "capacity": cap,
                "load": route_load,
                "utilization_pct": (route_load / cap * 100.0) if cap > 0 else 0.0,
                "distance_km": route_dist_km,
                "num_stops": len(customer_stops),
                "used": is_used,
                "color": color,
                "node_sequence": node_sequence,
                "stop_labels": stop_labels,
                "route_string": " → ".join(stop_labels),
                "coords": [coords[n] for n in node_sequence],
                "customer_stops": customer_stops,
            }
        )

    vehicles_used = sum(1 for r in routes if r["used"])
    customers_served = len(customer_assignments)
    fleet_util_pct = (total_load_served / total_capacity * 100.0) if total_capacity > 0 else 0.0
    used_util_pct = (total_load_served / used_capacity * 100.0) if used_capacity > 0 else 0.0

    return {
        "ok": True,
        "status": status_name,
        "solve_time_ms": elapsed_ms,
        "time_limit_sec": time_limit_sec,
        "objective_km": solution.ObjectiveValue() / 1000.0,
        "total_distance_km": total_distance_km,
        "vehicles_used": vehicles_used,
        "total_vehicles": len(vehicles),
        "customers_served": customers_served,
        "total_customers": len(customers),
        "total_load": total_load_served,
        "total_capacity": total_capacity,
        "used_capacity": used_capacity,
        "fleet_utilization_pct": fleet_util_pct,
        "used_utilization_pct": used_util_pct,
        "routes": routes,
        "customer_assignments": customer_assignments,
    }


# ---------------------------------------------------------------------------
# Interactive Plotly Map Builder
# ---------------------------------------------------------------------------
def fmt_demand(value) -> str:
    """Show a blank demand cell as '?' instead of crashing."""
    return "?" if pd.isna(value) else str(int(value))


def build_route_map(
    depots_df: pd.DataFrame,
    customers_df: pd.DataFrame,
    result: Dict | None,
) -> go.Figure:
    """Create an interactive Plotly map using Scattermap (fallback to Scattermapbox)."""
    use_scattermap = hasattr(go, "Scattermap")
    TraceCls = go.Scattermap if use_scattermap else go.Scattermapbox

    fig = go.Figure()

    # 1. Route lines (only after optimization)
    if result and result.get("ok"):
        for r in result["routes"]:
            if not r["used"]:
                continue
            lats = [c[0] for c in r["coords"]]
            lons = [c[1] for c in r["coords"]]
            fig.add_trace(
                TraceCls(
                    lat=lats,
                    lon=lons,
                    mode="lines",
                    line=dict(width=4, color=r["color"]),
                    name=f"{r['vehicle_id']} ({r['depot_id']}) — {r['distance_km']:.2f} km",
                    hoverinfo="text",
                    text=(
                        f"<b>{r['vehicle_id']}</b> (Depot: {r['depot_id']})<br>"
                        f"Route: {r['route_string']}<br>"
                        f"Load: {r['load']} / {r['capacity']} ({r['utilization_pct']:.1f}%)<br>"
                        f"Distance: {r['distance_km']:.2f} km"
                    ),
                )
            )

    # 2. Customer markers
    if result and result.get("ok"):
        assignments = result["customer_assignments"]
        for r in result["routes"]:
            if not r["used"]:
                continue
            stops = r["customer_stops"]
            # White ring behind customer markers for crisp contrast
            fig.add_trace(
                TraceCls(
                    lat=[s["lat"] for s in stops],
                    lon=[s["lon"] for s in stops],
                    mode="markers",
                    marker=dict(size=22, color="#ffffff", opacity=0.95),
                    showlegend=False,
                    hoverinfo="skip",
                )
            )
            fig.add_trace(
                TraceCls(
                    lat=[s["lat"] for s in stops],
                    lon=[s["lon"] for s in stops],
                    mode="markers+text",
                    marker=dict(size=16, color=r["color"], opacity=0.98),
                    text=[f"{s['sequence']}: {s['customer_id']}" for s in stops],
                    textposition="top center",
                    textfont=dict(size=11, color="#0f172a"),
                    name=f"{r['vehicle_id']} Stops",
                    showlegend=False,
                    hovertext=[
                        (
                            f"<b>{s['customer_id']} — {s['name']}</b><br>"
                            f"Assigned Vehicle: {s['vehicle_id']} (Depot: {s['depot_id']})<br>"
                            f"Delivery Sequence: Stop #{s['sequence']}<br>"
                            f"Demand: {s['demand']} units<br>"
                            f"Coords: ({s['lat']:.4f}, {s['lon']:.4f})"
                        )
                        for s in stops
                    ],
                    hoverinfo="text",
                )
            )
        # Any unserved (edge case)
        unserved = customers_df[~customers_df["customer_id"].isin(assignments.keys())]
    else:
        unserved = customers_df

    if not unserved.empty:
        fig.add_trace(
            TraceCls(
                lat=unserved["lat"].tolist(),
                lon=unserved["lon"].tolist(),
                mode="markers+text",
                marker=dict(size=14, color="#475569", opacity=0.9),
                text=[f"{r['customer_id']} ({fmt_demand(r['demand'])})" for _, r in unserved.iterrows()],
                textposition="top center",
                textfont=dict(size=11, color="#0f172a"),
                name="Customers (demand)",
                hovertext=[
                    (
                        f"<b>{r['customer_id']} — {r['name']}</b><br>"
                        f"Demand: {fmt_demand(r['demand'])} units<br>"
                        f"Coords: ({r['lat']:.4f}, {r['lon']:.4f})"
                    )
                    for _, r in unserved.iterrows()
                ],
                hoverinfo="text",
            )
        )

    # 3. Depot markers (drawn last so they stay on top, with crisp white halo)
    fig.add_trace(
        TraceCls(
            lat=depots_df["lat"].tolist(),
            lon=depots_df["lon"].tolist(),
            mode="markers",
            marker=dict(size=26, color="#ffffff", opacity=1.0),
            showlegend=False,
            hoverinfo="skip",
        )
    )
    fig.add_trace(
        TraceCls(
            lat=depots_df["lat"].tolist(),
            lon=depots_df["lon"].tolist(),
            mode="markers+text",
            marker=dict(size=19, color="#0f172a", opacity=1.0),
            text=[f"DEPOT {r['depot_id']}" for _, r in depots_df.iterrows()],
            textposition="bottom center",
            textfont=dict(size=12, color="#0f172a"),
            name="Depots",
            hovertext=[
                (
                    f"<b>Depot {r['depot_id']} — {r['name']}</b><br>"
                    f"Coords: ({r['lat']:.4f}, {r['lon']:.4f})"
                )
                for _, r in depots_df.iterrows()
            ],
            hoverinfo="text",
        )
    )

    all_lats = pd.concat([depots_df["lat"], customers_df["lat"]])
    all_lons = pd.concat([depots_df["lon"], customers_df["lon"]])
    center_lat = float(all_lats.mean())
    center_lon = float(all_lons.mean())
    span = max(float(all_lats.max() - all_lats.min()), float(all_lons.max() - all_lons.min()), 0.05)
    zoom = 11.4 if span < 0.22 else (10.5 if span < 0.5 else 9.0)

    map_layout = dict(
        style="carto-positron",
        center=dict(lat=center_lat, lon=center_lon),
        zoom=zoom,
    )
    layout_kwargs = dict(
        margin=dict(l=0, r=0, t=10, b=0),
        height=540,
        legend=dict(
            orientation="h",
            yanchor="bottom",
            y=1.01,
            xanchor="left",
            x=0.0,
            bgcolor="rgba(255,255,255,0.88)",
            bordercolor="#cbd5e1",
            borderwidth=1,
        ),
    )
    if use_scattermap:
        layout_kwargs["map"] = map_layout
    else:
        layout_kwargs["mapbox"] = map_layout

    fig.update_layout(**layout_kwargs)
    return fig


def build_utilization_chart(routes: List[Dict]) -> go.Figure:
    """Simple grouped bar chart comparing load vs remaining capacity per vehicle."""
    labels = [f"{r['vehicle_id']} ({r['depot_id']})" for r in routes]
    loads = [r["load"] for r in routes]
    remaining = [max(0, r["capacity"] - r["load"]) for r in routes]
    colors = [r["color"] for r in routes]

    fig = go.Figure()
    fig.add_trace(
        go.Bar(
            name="Assigned Load",
            x=labels,
            y=loads,
            marker_color=colors,
            text=[f"{r['load']} ({r['utilization_pct']:.0f}%)" for r in routes],
            textposition="inside",
        )
    )
    fig.add_trace(
        go.Bar(
            name="Unused Capacity",
            x=labels,
            y=remaining,
            marker_color="#e2e8f0",
            text=[f"{rem}" if rem > 0 else "" for rem in remaining],
            textposition="inside",
            textfont=dict(color="#475569"),
        )
    )
    fig.update_layout(
        barmode="stack",
        height=280,
        margin=dict(l=10, r=10, t=30, b=10),
        yaxis_title="Demand Units",
        legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1.0),
        template="plotly_white",
    )
    return fig


# ---------------------------------------------------------------------------
# Session State Management
# ---------------------------------------------------------------------------
def init_state() -> None:
    if "depots_df" not in st.session_state:
        st.session_state.depots_df = get_default_depots()
    if "customers_df" not in st.session_state:
        st.session_state.customers_df = get_default_customers()
    if "vehicles_df" not in st.session_state:
        st.session_state.vehicles_df = get_default_vehicles()
    if "result" not in st.session_state:
        st.session_state.result = None
    if "editor_version" not in st.session_state:
        st.session_state.editor_version = 0


def reset_sample_data() -> None:
    st.session_state.depots_df = get_default_depots()
    st.session_state.customers_df = get_default_customers()
    st.session_state.vehicles_df = get_default_vehicles()
    st.session_state.result = None
    st.session_state.editor_version += 1


init_state()

# ---------------------------------------------------------------------------
# Header
# ---------------------------------------------------------------------------
st.markdown(
    """
    <div class="routix-header">
        <h1>ROUTIX</h1>
        <p>Hybrid Adaptive Routing &amp; Multi-Depot Optimization — Working MVP</p>
        <span class="routix-badge">Solver: Google OR-Tools CVRP</span>
        <span class="routix-badge">Distance: Haversine (km)</span>
        <span class="routix-badge">Data: Synthetic Sample</span>
    </div>
    """,
    unsafe_allow_html=True,
)

# ---------------------------------------------------------------------------
# Editable Synthetic Input Data
# ---------------------------------------------------------------------------
# The DataFrames passed to st.data_editor stay unchanged between reruns, so edits
# are not lost. The edited copies are stored separately and used everywhere else.
with st.expander("View / Edit Synthetic Input Data", expanded=False):
    st.caption(
        "Edit coordinates, demands, or capacities below, then click **Optimize Routes** again. "
        "Use **Reset Sample Data** in the sidebar to restore defaults."
    )
    ver = st.session_state.editor_version
    t_depots, t_customers, t_vehicles = st.tabs(["Depots (2)", "Customers (10)", "Vehicles (4)"])

    with t_depots:
        depots_df = st.data_editor(
            st.session_state.depots_df,
            key=f"depots_editor_{ver}",
            width="stretch",
            hide_index=True,
            num_rows="fixed",
        )

    with t_customers:
        customers_df = st.data_editor(
            st.session_state.customers_df,
            key=f"customers_editor_{ver}",
            width="stretch",
            hide_index=True,
            num_rows="fixed",
            column_config={
                "demand": st.column_config.NumberColumn("demand", min_value=0, step=1),
            },
        )

    with t_vehicles:
        vehicles_df = st.data_editor(
            st.session_state.vehicles_df,
            key=f"vehicles_editor_{ver}",
            width="stretch",
            hide_index=True,
            num_rows="fixed",
            column_config={
                "depot_id": st.column_config.SelectboxColumn(
                    "depot_id",
                    options=depots_df["depot_id"].dropna().tolist(),
                ),
                "capacity": st.column_config.NumberColumn("capacity", min_value=1, step=1),
            },
        )

# Discard an old solution when the input data has changed
data_now = (depots_df, customers_df, vehicles_df)
data_before = st.session_state.get("data_snapshot")
if data_before is not None and not all(a.equals(b) for a, b in zip(data_now, data_before)):
    st.session_state.result = None
st.session_state.data_snapshot = tuple(df.copy() for df in data_now)

# ---------------------------------------------------------------------------
# Sidebar Controls
# ---------------------------------------------------------------------------
with st.sidebar:
    st.header("Optimization Controls")
    st.caption(
        "MVP uses **Google OR-Tools** (Multi-Depot Capacitated VRP) with "
        "`PATH_CHEAPEST_ARC` + `GUIDED_LOCAL_SEARCH`."
    )
    time_limit_sec = st.slider(
        "Solver Time Limit (seconds)",
        min_value=1,
        max_value=15,
        value=5,
        help="Maximum time allocated to OR-Tools local search.",
    )

    optimize_clicked = st.button(
        "Optimize Routes",
        type="primary",
        width="stretch",
    )
    reset_clicked = st.button(
        "Reset Sample Data",
        width="stretch",
    )

    if reset_clicked:
        reset_sample_data()
        st.rerun()

    st.divider()
    st.subheader("Current Dataset Summary")
    st.write(f"- **Depots:** {len(depots_df)}")
    st.write(f"- **Customers:** {len(customers_df)}")
    st.write(f"- **Vehicles:** {len(vehicles_df)}")
    st.write(f"- **Total Demand:** {int(customers_df['demand'].sum())} units")
    st.write(f"- **Total Fleet Capacity:** {int(vehicles_df['capacity'].sum())} units")

    st.divider()
    st.info(
        "**Synthetic Data Notice:** All depots, customer coordinates, demands, and "
        "vehicle capacities loaded by default are synthetic placeholder data created "
        "for this MVP demo."
    )
    st.caption(
        "Scope note: Only Google OR-Tools multi-depot CVRP is implemented in this MVP. "
        "ALNS, VNS, Tabu Search, and Graph Matching are not implemented."
    )

# Run optimization when button is clicked
if optimize_clicked:
    with st.spinner("Running Google OR-Tools multi-depot CVRP solver..."):
        st.session_state.result = solve_multi_depot_cvrp(
            depots_df,
            customers_df,
            vehicles_df,
            time_limit_sec=time_limit_sec,
        )

result = st.session_state.result

# ---------------------------------------------------------------------------
# KPI Summary Row
# ---------------------------------------------------------------------------
if result and result.get("ok"):
    c1, c2, c3, c4, c5 = st.columns(5)
    c1.metric("Total Distance", f"{result['total_distance_km']:.2f} km")
    c2.metric("Vehicles Used", f"{result['vehicles_used']} / {result['total_vehicles']}")
    c3.metric("Customers Served", f"{result['customers_served']} / {result['total_customers']}")
    c4.metric(
        "Capacity Utilization (Used)",
        f"{result['used_utilization_pct']:.1f}%",
        help="Total delivered demand divided by capacity of active vehicles.",
    )
    c5.metric(
        "Fleet Utilization (All)",
        f"{result['fleet_utilization_pct']:.1f}%",
        help="Total delivered demand divided by total capacity of all vehicles.",
    )
    st.success(
        f"Optimization complete — OR-Tools status: **{result['status']}** "
        f"| Solve time: **{result['solve_time_ms']:.1f} ms** "
        f"| Total demand loaded: **{result['total_load']} / {result['total_capacity']} units**"
    )
elif result and not result.get("ok"):
    st.error(result["error"])
else:
    st.info(
        "Synthetic sample data loaded (**2 depots, 10 customers, 4 vehicles**). "
        "Click **Optimize Routes** in the sidebar to compute multi-depot routes with OR-Tools."
    )

# ---------------------------------------------------------------------------
# Interactive Map + Route Breakdown
# ---------------------------------------------------------------------------
map_col, side_col = st.columns([1.65, 1.0], gap="medium")

with map_col:
    st.subheader("Interactive Route Map")
    fig = build_route_map(
        depots_df,
        customers_df,
        result,
    )
    st.plotly_chart(fig, width="stretch")
    st.caption(
        "Map shows straight-line Haversine connections between stops. "
        "Dark markers = depots; numbered colored markers = customer delivery sequence."
    )

with side_col:
    st.subheader("Capacity Utilization & Status")
    if result and result.get("ok"):
        util_fig = build_utilization_chart(result["routes"])
        st.plotly_chart(util_fig, width="stretch")

        summary_rows = [
            {
                "Vehicle": r["vehicle_id"],
                "Depot": r["depot_id"],
                "Stops": r["num_stops"],
                "Load / Cap": f"{r['load']} / {r['capacity']}",
                "Util (%)": round(r["utilization_pct"], 1),
                "Dist (km)": round(r["distance_km"], 2),
            }
            for r in result["routes"]
        ]
        st.dataframe(pd.DataFrame(summary_rows), width="stretch", hide_index=True)
    else:
        st.write("Run optimization to inspect per-vehicle capacity utilization and stop counts.")
        st.dataframe(
            vehicles_df.rename(
                columns={"vehicle_id": "Vehicle", "depot_id": "Depot", "capacity": "Capacity"}
            ),
            width="stretch",
            hide_index=True,
        )

# ---------------------------------------------------------------------------
# Detailed Route Cards
# ---------------------------------------------------------------------------
if result and result.get("ok"):
    st.subheader("Route Details")
    for r in result["routes"]:
        status_tag = "ACTIVE" if r["used"] else "IDLE"
        header = (
            f"{r['vehicle_id']} | Depot {r['depot_id']} | {status_tag} | "
            f"{r['num_stops']} stops | {r['load']}/{r['capacity']} units "
            f"({r['utilization_pct']:.1f}%) | {r['distance_km']:.2f} km"
        )
        with st.expander(header, expanded=r["used"]):
            st.markdown(f"**Sequence:** `{r['route_string']}`")
            if r["customer_stops"]:
                stop_df = pd.DataFrame(
                    [
                        {
                            "Seq": s["sequence"],
                            "Customer": s["customer_id"],
                            "Location": s["name"],
                            "Demand": s["demand"],
                            "Latitude": round(s["lat"], 4),
                            "Longitude": round(s["lon"], 4),
                        }
                        for s in r["customer_stops"]
                    ]
                )
                st.dataframe(stop_df, width="stretch", hide_index=True)
            else:
                st.caption("No customers assigned to this vehicle.")
