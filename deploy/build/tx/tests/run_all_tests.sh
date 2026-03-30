#!/bin/bash
# ============================================================================
# BMC iNET-11A — Loopback Load Test Suite
#
# Runs from a SINGLE CLIENT MACHINE (e.g., RX or any network machine).
# This machine is BOTH the sender (sends data to TX) AND the destination
# (runs listeners to catch data forwarded by RX after going through diode).
#
# Data flow:
#   This Machine → (LAN) → TX:service_port → (Diode) → RX → (forward) → This Machine:listener
#
# Prerequisites:
#   - socat, nc, curl installed
#   - SSH key or password access to TX and RX
#   - FTP users created on TX (for file transfer test)
#
# Usage (from RX machine 192.168.1.39):
#   bash run_all_tests.sh
#
# Usage (from any machine):
#   bash run_all_tests.sh --tx-ip 192.168.1.36 --rx-ip 192.168.1.39 --my-ip 192.168.1.39
# ============================================================================

set -uo pipefail

# ─── Configuration ──────────────────────────────────────────────────────────
TX_IP="${TX_IP:-192.168.1.36}"        # Data Diode TX side (public IP)
RX_IP="${RX_IP:-192.168.1.39}"        # Data Diode RX side (public IP)
MY_IP="${MY_IP:-192.168.1.39}"        # This machine's IP (for listeners)

# TX service listen ports (where clients send data TO)
FTP_PORT=21
TCP_PORT=8888
UDP_PORT=1234
VIDEO_PORT1=46465
VIDEO_PORT2=46464
SYSLOG_PORT=514
SNMP_PORT=162

# Internal Diode ports (RX side — where data arrives from diode)
# These are the ports RX socat listens on before forwarding to destination
DIODE_UDP_RX=1001
DIODE_VIDEO_RX1=1011
DIODE_VIDEO_RX2=1012
DIODE_SYSLOG_RX=1021
DIODE_SNMP_RX=1022

# Test parameters
FTP_USER="${FTP_USER:-testuser}"
FTP_PASS="${FTP_PASS:-testpass}"
FTP_FILE_SIZE_KB=100
TCP_CONNECTIONS=5
UDP_PACKETS=50
VIDEO_FRAMES=100
SYSLOG_MSGS=50
SNMP_TRAPS=20
WAIT_TIME=15       # seconds to wait for data to pass through diode

# Listener ports on this machine (where RX forwards data TO)
LISTEN_TCP=28888
LISTEN_UDP=21234
LISTEN_VIDEO1=26465
LISTEN_VIDEO2=26464
LISTEN_SYSLOG=20514
LISTEN_SNMP=20162

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
BOLD='\033[1m'
NC='\033[0m'

PASS=0
FAIL=0
SKIP=0
RESULTS=()
LISTENER_PIDS=()

# ─── Utility Functions ──────────────────────────────────────────────────────

log_info()  { echo -e "${CYAN}[INFO]${NC} $*"; }
log_pass()  { echo -e "${GREEN}[PASS]${NC} $*"; ((PASS++)); RESULTS+=("PASS|$*"); }
log_fail()  { echo -e "${RED}[FAIL]${NC} $*"; ((FAIL++)); RESULTS+=("FAIL|$*"); }
log_skip()  { echo -e "${YELLOW}[SKIP]${NC} $*"; ((SKIP++)); RESULTS+=("SKIP|$*"); }
separator() { echo -e "${CYAN}══════════════════════════════════════════════════════════${NC}"; }

start_listener() {
    # Start a background listener and save PID
    local proto=$1 port=$2 logfile=$3
    if [ "$proto" = "tcp" ]; then
        socat -u TCP4-LISTEN:${port},reuseaddr,fork OPEN:${logfile},creat,append &
    else
        socat -u UDP4-LISTEN:${port},reuseaddr OPEN:${logfile},creat,append &
    fi
    LISTENER_PIDS+=($!)
    sleep 0.3
}

cleanup() {
    log_info "Cleaning up listeners..."
    for pid in "${LISTENER_PIDS[@]:-}"; do
        kill "$pid" 2>/dev/null
    done
    rm -f /tmp/diode_test_* 2>/dev/null
}

trap cleanup EXIT

# ─── TEST 1: File Transfer via FTP ──────────────────────────────────────────

test_file_transfer() {
    separator
    log_info "TEST 1: File Transfer — FTP upload → Diode → RX push_queue"

    # Check if curl is available for FTP
    if ! command -v curl &>/dev/null; then
        log_skip "File Transfer: curl not installed"
        return
    fi

    # Generate test file
    local test_file="/tmp/diode_test_ft_$(date +%s).bin"
    local test_name="diode_test_$(date +%s).bin"
    dd if=/dev/urandom of="${test_file}" bs=1K count=$FTP_FILE_SIZE_KB 2>/dev/null
    local src_md5=$(md5sum "${test_file}" | cut -d' ' -f1)
    log_info "  Generated ${FTP_FILE_SIZE_KB}KB file, MD5: ${src_md5}"

    # Upload via FTP to TX
    log_info "  Uploading via FTP to ${TX_IP}:${FTP_PORT}..."
    local ftp_result=$(curl -s -T "${test_file}" "ftp://${FTP_USER}:${FTP_PASS}@${TX_IP}:${FTP_PORT}/${test_name}" 2>&1)

    if [ $? -ne 0 ]; then
        log_fail "File Transfer: FTP upload failed — ${ftp_result}"
        rm -f "${test_file}"
        return
    fi

    log_info "  FTP upload done. Waiting ${WAIT_TIME}s for diode transfer..."
    sleep "$WAIT_TIME"

    # Check on RX if file arrived in push_queue
    local rx_file=$(ssh ${RX_IP} "find /home/bmc/push_queue/ -name '${test_name}' 2>/dev/null" 2>/dev/null)

    if [ -n "$rx_file" ]; then
        local rx_md5=$(ssh ${RX_IP} "md5sum '${rx_file}' 2>/dev/null | cut -d' ' -f1" 2>/dev/null)
        if [ "$src_md5" = "$rx_md5" ]; then
            log_pass "File Transfer: File received, MD5 verified ✓"
        else
            log_fail "File Transfer: File arrived but MD5 mismatch (src=${src_md5} rx=${rx_md5})"
        fi
        ssh ${RX_IP} "rm -f '${rx_file}'" 2>/dev/null
    else
        log_fail "File Transfer: File not found on RX after ${WAIT_TIME}s"
    fi

    rm -f "${test_file}"
}

# ─── TEST 2: TCP Forwarder ──────────────────────────────────────────────────

test_tcp_forward() {
    separator
    log_info "TEST 2: TCP Forwarder — ${TCP_CONNECTIONS} concurrent connections"

    local rx_log="/tmp/diode_test_tcp.log"
    local test_token="TCP_TEST_$(date +%s)"
    > "$rx_log"

    # Start TCP listener on this machine (destination for RX forwarding)
    start_listener tcp $LISTEN_TCP "$rx_log"
    log_info "  Listener started on port ${LISTEN_TCP}"

    # Send TCP connections to TX
    log_info "  Sending ${TCP_CONNECTIONS} TCP connections to ${TX_IP}:${TCP_PORT}..."
    local pids=()
    for i in $(seq 1 $TCP_CONNECTIONS); do
        (echo "${test_token}_CONN${i}" | nc -w 5 ${TX_IP} ${TCP_PORT} 2>/dev/null) &
        pids+=($!)
    done
    for pid in "${pids[@]}"; do
        wait "$pid" 2>/dev/null
    done

    log_info "  Waiting ${WAIT_TIME}s for diode forwarding..."
    sleep "$WAIT_TIME"

    local rx_count=$(grep -c "${test_token}" "$rx_log" 2>/dev/null || echo "0")
    if [ "$rx_count" -ge "$TCP_CONNECTIONS" ]; then
        log_pass "TCP Forward: ${rx_count}/${TCP_CONNECTIONS} connections forwarded"
    elif [ "$rx_count" -gt 0 ]; then
        log_fail "TCP Forward: ${rx_count}/${TCP_CONNECTIONS} (partial loss)"
    else
        log_fail "TCP Forward: No data received"
    fi
}

# ─── TEST 3: UDP Forwarder ──────────────────────────────────────────────────

test_udp_forward() {
    separator
    log_info "TEST 3: UDP Forwarder — ${UDP_PACKETS} packets"

    local rx_log="/tmp/diode_test_udp.log"
    local test_token="UDP_TEST_$(date +%s)"
    > "$rx_log"

    start_listener udp $LISTEN_UDP "$rx_log"
    log_info "  Listener started on port ${LISTEN_UDP}"

    log_info "  Sending ${UDP_PACKETS} UDP packets to ${TX_IP}:${UDP_PORT}..."
    for p in $(seq 1 $UDP_PACKETS); do
        echo "${test_token}_PKT${p}" | socat - UDP4:${TX_IP}:${UDP_PORT} 2>/dev/null
    done

    log_info "  Waiting ${WAIT_TIME}s..."
    sleep "$WAIT_TIME"

    local rx_count=$(grep -c "${test_token}" "$rx_log" 2>/dev/null || echo "0")
    local pct=$((rx_count * 100 / UDP_PACKETS))

    if [ "$pct" -ge 90 ]; then
        log_pass "UDP Forward: ${rx_count}/${UDP_PACKETS} packets (${pct}%)"
    elif [ "$pct" -ge 50 ]; then
        log_fail "UDP Forward: ${rx_count}/${UDP_PACKETS} (${pct}% — high loss)"
    else
        log_fail "UDP Forward: ${rx_count}/${UDP_PACKETS} (${pct}%)"
    fi
}

# ─── TEST 4: Video Stream ──────────────────────────────────────────────────

test_video_stream() {
    separator
    log_info "TEST 4: Video Stream — 2 streams × ${VIDEO_FRAMES} frames"

    local rx_log1="/tmp/diode_test_video1.bin"
    local rx_log2="/tmp/diode_test_video2.bin"
    > "$rx_log1"
    > "$rx_log2"

    start_listener udp $LISTEN_VIDEO1 "$rx_log1"
    start_listener udp $LISTEN_VIDEO2 "$rx_log2"
    log_info "  Listeners started on ports ${LISTEN_VIDEO1},${LISTEN_VIDEO2}"

    log_info "  Sending ${VIDEO_FRAMES} frames per stream (1400B each)..."
    (dd if=/dev/urandom bs=1400 count=$VIDEO_FRAMES 2>/dev/null | socat - UDP4:${TX_IP}:${VIDEO_PORT1}) &
    local pid1=$!
    (dd if=/dev/urandom bs=1400 count=$VIDEO_FRAMES 2>/dev/null | socat - UDP4:${TX_IP}:${VIDEO_PORT2}) &
    local pid2=$!
    wait $pid1 $pid2 2>/dev/null

    log_info "  Waiting ${WAIT_TIME}s..."
    sleep "$WAIT_TIME"

    local size1=$(stat -c%s "$rx_log1" 2>/dev/null || echo "0")
    local size2=$(stat -c%s "$rx_log2" 2>/dev/null || echo "0")
    local expected=$((VIDEO_FRAMES * 1400))
    local ok=0
    [ "$size1" -gt 0 ] && ((ok++))
    [ "$size2" -gt 0 ] && ((ok++))

    if [ "$ok" -eq 2 ]; then
        log_pass "Video Stream: Stream1=${size1}B Stream2=${size2}B (expected ~${expected}B each)"
    elif [ "$ok" -eq 1 ]; then
        log_fail "Video Stream: Only 1/2 streams received"
    else
        log_fail "Video Stream: No data received"
    fi
}

# ─── TEST 5: SysLog ─────────────────────────────────────────────────────────

test_syslog() {
    separator
    log_info "TEST 5: SysLog — ${SYSLOG_MSGS} messages"

    local rx_log="/tmp/diode_test_syslog.log"
    local test_token="SYSLOG_TEST_$(date +%s)"
    > "$rx_log"

    start_listener udp $LISTEN_SYSLOG "$rx_log"
    log_info "  Listener started on port ${LISTEN_SYSLOG}"

    log_info "  Sending ${SYSLOG_MSGS} syslog messages to ${TX_IP}:${SYSLOG_PORT}..."
    for i in $(seq 1 $SYSLOG_MSGS); do
        echo "<14>${test_token}_MSG${i}" | socat - UDP4:${TX_IP}:${SYSLOG_PORT} 2>/dev/null
    done

    log_info "  Waiting ${WAIT_TIME}s..."
    sleep "$WAIT_TIME"

    local rx_count=$(grep -c "${test_token}" "$rx_log" 2>/dev/null || echo "0")
    local pct=$((rx_count * 100 / SYSLOG_MSGS))

    if [ "$pct" -ge 90 ]; then
        log_pass "SysLog: ${rx_count}/${SYSLOG_MSGS} messages (${pct}%)"
    elif [ "$pct" -ge 50 ]; then
        log_fail "SysLog: ${rx_count}/${SYSLOG_MSGS} (${pct}% — high loss)"
    else
        log_fail "SysLog: ${rx_count}/${SYSLOG_MSGS} (${pct}%)"
    fi
}

# ─── TEST 6: SNMP Traps ────────────────────────────────────────────────────

test_snmp_trap() {
    separator
    log_info "TEST 6: SNMP Traps — ${SNMP_TRAPS} traps"

    local rx_log="/tmp/diode_test_snmp.log"
    local test_token="SNMP_TEST_$(date +%s)"
    > "$rx_log"

    start_listener udp $LISTEN_SNMP "$rx_log"
    log_info "  Listener started on port ${LISTEN_SNMP}"

    log_info "  Sending ${SNMP_TRAPS} traps to ${TX_IP}:${SNMP_PORT}..."
    for i in $(seq 1 $SNMP_TRAPS); do
        echo "${test_token}_TRAP${i}" | socat - UDP4:${TX_IP}:${SNMP_PORT} 2>/dev/null
    done

    log_info "  Waiting ${WAIT_TIME}s..."
    sleep "$WAIT_TIME"

    local rx_count=$(grep -c "${test_token}" "$rx_log" 2>/dev/null || echo "0")
    local pct=$((rx_count * 100 / SNMP_TRAPS))

    if [ "$pct" -ge 90 ]; then
        log_pass "SNMP Traps: ${rx_count}/${SNMP_TRAPS} received (${pct}%)"
    else
        log_fail "SNMP Traps: ${rx_count}/${SNMP_TRAPS} (${pct}%)"
    fi
}

# ─── TEST 7: Combined Load ─────────────────────────────────────────────────

test_combined_load() {
    separator
    log_info "TEST 7: COMBINED LOAD — All services simultaneously"

    local tcp_log="/tmp/diode_test_comb_tcp.log"
    local udp_log="/tmp/diode_test_comb_udp.log"
    local syslog_log="/tmp/diode_test_comb_syslog.log"
    local test_token="COMBINED_$(date +%s)"
    > "$tcp_log"; > "$udp_log"; > "$syslog_log"

    # Start listeners
    start_listener tcp $((LISTEN_TCP+1)) "$tcp_log"
    start_listener udp $((LISTEN_UDP+1)) "$udp_log"
    start_listener udp $((LISTEN_SYSLOG+1)) "$syslog_log"
    sleep 1

    log_info "  Launching simultaneous traffic..."

    # TCP: 3 connections
    for i in $(seq 1 3); do
        (echo "${test_token}_TCP_${i}" | nc -w 5 ${TX_IP} ${TCP_PORT} 2>/dev/null) &
    done

    # UDP: 30 packets
    (for p in $(seq 1 30); do echo "${test_token}_UDP_${p}" | socat - UDP4:${TX_IP}:${UDP_PORT} 2>/dev/null; done) &

    # SysLog: 30 messages
    (for p in $(seq 1 30); do echo "<14>${test_token}_SYS_${p}" | socat - UDP4:${TX_IP}:${SYSLOG_PORT} 2>/dev/null; done) &

    # Video: frames
    (dd if=/dev/urandom bs=1400 count=50 2>/dev/null | socat - UDP4:${TX_IP}:${VIDEO_PORT1}) &

    # File: small test file
    local cfile="/tmp/diode_test_combined.bin"
    dd if=/dev/urandom of="$cfile" bs=1K count=10 2>/dev/null
    curl -s -T "$cfile" "ftp://${FTP_USER}:${FTP_PASS}@${TX_IP}:${FTP_PORT}/combined_test.bin" 2>/dev/null &

    wait 2>/dev/null

    log_info "  All traffic sent. Waiting ${WAIT_TIME}s..."
    sleep "$WAIT_TIME"

    local tcp_ok=$(grep -c "${test_token}" "$tcp_log" 2>/dev/null || echo "0")
    local udp_ok=$(grep -c "${test_token}" "$udp_log" 2>/dev/null || echo "0")
    local sys_ok=$(grep -c "${test_token}" "$syslog_log" 2>/dev/null || echo "0")

    local total=$((tcp_ok + udp_ok + sys_ok))
    log_info "  Results: TCP=${tcp_ok}/3  UDP=${udp_ok}/30  SysLog=${sys_ok}/30  Total=${total}/63"

    local pct=$((total * 100 / 63))
    if [ "$pct" -ge 80 ]; then
        log_pass "Combined Load: ${total}/63 items (${pct}%) — under simultaneous load"
    elif [ "$pct" -ge 50 ]; then
        log_fail "Combined Load: ${total}/63 (${pct}% — degraded under load)"
    else
        log_fail "Combined Load: ${total}/63 (${pct}% — severe degradation)"
    fi

    rm -f "$cfile"
}

# ─── Setup: Temporarily redirect RX services to this machine ────────────────

setup_rx_redirect() {
    log_info "Setting up RX forwarding to ${MY_IP} for testing..."
    log_info "(This temporarily changes RX socat destinations)"

    ssh bmc@${RX_IP} "
        # Stop existing RX socat services
        sudo systemctl stop diode-udp-rx diode-syslog-rx diode-snmptrap-rx 2>/dev/null

        # Start temp socat forwarders pointing to test machine
        nohup socat UDP4-LISTEN:1001,fork UDP4-DATAGRAM:${MY_IP}:${LISTEN_UDP} >/dev/null 2>&1 &
        nohup socat UDP4-LISTEN:1011,fork UDP4-DATAGRAM:${MY_IP}:${LISTEN_VIDEO1} >/dev/null 2>&1 &
        nohup socat UDP4-LISTEN:1012,fork UDP4-DATAGRAM:${MY_IP}:${LISTEN_VIDEO2} >/dev/null 2>&1 &
        nohup socat UDP4-LISTEN:1021,fork UDP4-DATAGRAM:${MY_IP}:${LISTEN_SYSLOG} >/dev/null 2>&1 &
        nohup socat UDP4-LISTEN:1022,fork UDP4-DATAGRAM:${MY_IP}:${LISTEN_SNMP} >/dev/null 2>&1 &
        echo 'RX redirected'
    " 2>/dev/null
    sleep 1
}

teardown_rx_redirect() {
    log_info "Restoring RX services..."
    ssh bmc@${RX_IP} "
        # Kill temp socat forwarders
        pkill -f 'socat UDP4-LISTEN:100[12]' 2>/dev/null
        pkill -f 'socat UDP4-LISTEN:102[12]' 2>/dev/null
        pkill -f 'socat UDP4-LISTEN:101[12]' 2>/dev/null

        # Restart original services
        sudo systemctl start diode-udp-rx diode-syslog-rx diode-snmptrap-rx 2>/dev/null
        echo 'RX restored'
    " 2>/dev/null
}

# ─── Parse args ─────────────────────────────────────────────────────────────

while [[ $# -gt 0 ]]; do
    case $1 in
        --tx-ip) TX_IP="$2"; shift 2 ;;
        --rx-ip) RX_IP="$2"; shift 2 ;;
        --my-ip) MY_IP="$2"; shift 2 ;;
        --ftp-user) FTP_USER="$2"; shift 2 ;;
        --ftp-pass) FTP_PASS="$2"; shift 2 ;;
        *) shift ;;
    esac
done

# ─── MAIN ───────────────────────────────────────────────────────────────────

main() {
    echo ""
    separator
    echo -e "${BOLD}${CYAN}  BMC iNET-11A — Loopback Load Test Suite${NC}"
    echo -e "${CYAN}  Client/Sender : ${MY_IP}${NC}"
    echo -e "${CYAN}  TX (Diode IN) : ${TX_IP}${NC}"
    echo -e "${CYAN}  RX (Diode OUT): ${RX_IP}${NC}"
    echo -e "${CYAN}  $(date)${NC}"
    separator
    echo ""

    # Setup: redirect RX forwarding to this machine
    setup_rx_redirect

    # Run tests
    test_file_transfer
    test_tcp_forward
    test_udp_forward
    test_video_stream
    test_syslog
    test_snmp_trap
    test_combined_load

    # Teardown: restore RX services
    teardown_rx_redirect

    # Print report
    echo ""
    separator
    echo -e "${BOLD}${CYAN}  TEST REPORT${NC}"
    separator
    for r in "${RESULTS[@]}"; do
        local status=$(echo "$r" | cut -d'|' -f1)
        local desc=$(echo "$r" | cut -d'|' -f2-)
        case "$status" in
            PASS) echo -e "  ${GREEN}✓ PASS${NC}  ${desc}" ;;
            FAIL) echo -e "  ${RED}✗ FAIL${NC}  ${desc}" ;;
            SKIP) echo -e "  ${YELLOW}⊘ SKIP${NC}  ${desc}" ;;
        esac
    done
    separator
    local total=$((PASS + FAIL + SKIP))
    if [ "$FAIL" -eq 0 ]; then
        echo -e "  ${GREEN}${BOLD}Result: ${PASS}/${total} PASSED — ALL OK${NC}"
    else
        echo -e "  ${YELLOW}Result: ${PASS} PASSED, ${FAIL} FAILED, ${SKIP} SKIPPED (of ${total})${NC}"
    fi
    separator
    echo ""
}

main "$@"
