#!/bin/bash
# ============================================================================
# BMC iNET-11A — QoS Bandwidth Manager
# Uses Linux tc (HTB) to allocate bandwidth per service on the diode link.
#
# Usage:
#   diode-qos.sh apply  <iface> <total_mbit> <file%> <tcp%> <video%> <syslog%> <snmp%>
#   diode-qos.sh remove <iface>
#   diode-qos.sh status <iface>
# ============================================================================

set -euo pipefail

# Destination ports on the internal diode link (TX → RX)
PORT_FILE=9009
PORT_TCP=2002
PORT_VIDEO1=1011
PORT_VIDEO2=1012
PORT_SYSLOG=1021
PORT_SNMP=1022

# ─── APPLY ──────────────────────────────────────────────────────────────────
do_apply() {
    local IFACE="$1"
    local TOTAL_MBIT="$2"
    local FILE_PCT="$3"
    local TCP_PCT="$4"
    local VIDEO_PCT="$5"
    local SYSLOG_PCT="$6"
    local SNMP_PCT="$7"

    # Calculate rates in mbit
    local FILE_RATE=$(( TOTAL_MBIT * FILE_PCT / 100 ))
    local TCP_RATE=$(( TOTAL_MBIT * TCP_PCT / 100 ))
    local VIDEO_RATE=$(( TOTAL_MBIT * VIDEO_PCT / 100 ))
    local SYSLOG_RATE=$(( TOTAL_MBIT * SYSLOG_PCT / 100 ))
    local SNMP_RATE=$(( TOTAL_MBIT * SNMP_PCT / 100 ))
    # Default class gets leftover
    local DEFAULT_RATE=$(( TOTAL_MBIT - FILE_RATE - TCP_RATE - VIDEO_RATE - SYSLOG_RATE - SNMP_RATE ))
    [ "$DEFAULT_RATE" -lt 1 ] && DEFAULT_RATE=1

    echo "[QoS] Applying HTB on $IFACE (total=${TOTAL_MBIT}mbit)"
    echo "[QoS] File:${FILE_RATE}m TCP:${TCP_RATE}m Video:${VIDEO_RATE}m SysLog:${SYSLOG_RATE}m SNMP:${SNMP_RATE}m Default:${DEFAULT_RATE}m"

    # Remove existing qdisc (ignore error if none)
    tc qdisc del dev "$IFACE" root 2>/dev/null || true

    # Root qdisc: HTB with default class 99
    tc qdisc add dev "$IFACE" root handle 1: htb default 99

    # Root class (total bandwidth)
    tc class add dev "$IFACE" parent 1: classid 1:1 htb \
        rate "${TOTAL_MBIT}mbit" ceil "${TOTAL_MBIT}mbit"

    # === Service classes (rate = guaranteed, ceil = can borrow up to total) ===

    # 1:10 — File Transfer (port 9009)
    tc class add dev "$IFACE" parent 1:1 classid 1:10 htb \
        rate "${FILE_RATE}mbit" ceil "${TOTAL_MBIT}mbit" prio 3
    tc qdisc add dev "$IFACE" parent 1:10 handle 10: sfq perturb 10

    # 1:20 — TCP Forwarder (port 2002)
    tc class add dev "$IFACE" parent 1:1 classid 1:20 htb \
        rate "${TCP_RATE}mbit" ceil "${TOTAL_MBIT}mbit" prio 2
    tc qdisc add dev "$IFACE" parent 1:20 handle 20: sfq perturb 10

    # 1:30 — Video Streaming (ports 1011 + 1012)
    tc class add dev "$IFACE" parent 1:1 classid 1:30 htb \
        rate "${VIDEO_RATE}mbit" ceil "${TOTAL_MBIT}mbit" prio 1
    tc qdisc add dev "$IFACE" parent 1:30 handle 30: sfq perturb 10

    # 1:40 — SysLog (port 1021)
    tc class add dev "$IFACE" parent 1:1 classid 1:40 htb \
        rate "${SYSLOG_RATE}mbit" ceil "${TOTAL_MBIT}mbit" prio 2
    tc qdisc add dev "$IFACE" parent 1:40 handle 40: sfq perturb 10

    # 1:50 — SNMP Traps (port 1022)
    tc class add dev "$IFACE" parent 1:1 classid 1:50 htb \
        rate "${SNMP_RATE}mbit" ceil "${TOTAL_MBIT}mbit" prio 2
    tc qdisc add dev "$IFACE" parent 1:50 handle 50: sfq perturb 10

    # 1:99 — Default (unmatched traffic)
    tc class add dev "$IFACE" parent 1:1 classid 1:99 htb \
        rate "${DEFAULT_RATE}mbit" ceil "${TOTAL_MBIT}mbit" prio 7
    tc qdisc add dev "$IFACE" parent 1:99 handle 99: sfq perturb 10

    # === Filters (u32 match on UDP dst port) ===

    # File Transfer
    tc filter add dev "$IFACE" parent 1: protocol ip prio 1 u32 \
        match ip dport "$PORT_FILE" 0xffff \
        match ip protocol 17 0xff \
        flowid 1:10

    # TCP Forwarder
    tc filter add dev "$IFACE" parent 1: protocol ip prio 1 u32 \
        match ip dport "$PORT_TCP" 0xffff \
        match ip protocol 17 0xff \
        flowid 1:20

    # Video Stream 1
    tc filter add dev "$IFACE" parent 1: protocol ip prio 1 u32 \
        match ip dport "$PORT_VIDEO1" 0xffff \
        match ip protocol 17 0xff \
        flowid 1:30

    # Video Stream 2
    tc filter add dev "$IFACE" parent 1: protocol ip prio 1 u32 \
        match ip dport "$PORT_VIDEO2" 0xffff \
        match ip protocol 17 0xff \
        flowid 1:30

    # SysLog
    tc filter add dev "$IFACE" parent 1: protocol ip prio 1 u32 \
        match ip dport "$PORT_SYSLOG" 0xffff \
        match ip protocol 17 0xff \
        flowid 1:40

    # SNMP Traps
    tc filter add dev "$IFACE" parent 1: protocol ip prio 1 u32 \
        match ip dport "$PORT_SNMP" 0xffff \
        match ip protocol 17 0xff \
        flowid 1:50

    echo "[QoS] Applied successfully."
}

# ─── REMOVE ─────────────────────────────────────────────────────────────────
do_remove() {
    local IFACE="$1"
    echo "[QoS] Removing all tc rules from $IFACE"
    tc qdisc del dev "$IFACE" root 2>/dev/null || true
    echo "[QoS] Removed."
}

# ─── STATUS ─────────────────────────────────────────────────────────────────
do_status() {
    local IFACE="$1"
    echo "=== Classes ==="
    tc -s class show dev "$IFACE" 2>/dev/null || echo "(no rules)"
    echo ""
    echo "=== Filters ==="
    tc -s filter show dev "$IFACE" 2>/dev/null || echo "(no filters)"
}

# ─── MAIN ───────────────────────────────────────────────────────────────────
case "${1:-}" in
    apply)
        [ $# -lt 8 ] && { echo "Usage: $0 apply <iface> <total_mbit> <file%> <tcp%> <video%> <syslog%> <snmp%>"; exit 1; }
        do_apply "$2" "$3" "$4" "$5" "$6" "$7" "$8"
        ;;
    remove)
        [ $# -lt 2 ] && { echo "Usage: $0 remove <iface>"; exit 1; }
        do_remove "$2"
        ;;
    status)
        [ $# -lt 2 ] && { echo "Usage: $0 status <iface>"; exit 1; }
        do_status "$2"
        ;;
    *)
        echo "Usage: $0 {apply|remove|status} <iface> [args...]"
        exit 1
        ;;
esac
