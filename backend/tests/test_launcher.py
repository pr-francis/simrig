"""Phone connection instructions for the port selected at startup."""

import run


def test_phone_instructions_use_matching_subnet_and_site_port(monkeypatch, capsys):
    monkeypatch.setattr(run, "lan_address", lambda: "192.168.1.108")
    monkeypatch.setattr(run.sys, "platform", "linux")
    monkeypatch.setattr(run.shutil, "which", lambda name: name)
    responses = {
        ("ip", "-o", "-4", "addr", "show"): (
            "1: lo inet 127.0.0.1/8 scope host lo\n"
            "2: wlan0 inet 192.168.1.108/25 brd 192.168.1.127"
        ),
        ("firewall-cmd", "--get-zone-of-interface", "wlan0"): "home",
    }
    monkeypatch.setattr(run, "network_info", lambda *args: responses[args])
    run.phone_instructions(5001)
    output = capsys.readouterr().out
    assert "http://192.168.1.108:5001/api/me" in output
    assert "--zone=home" in output
    assert 'source address="192.168.1.0/25" port port="5001"' in output
    assert "--timeout=15m" in output


def test_missing_network_tools_preserve_phone_url(monkeypatch, capsys):
    monkeypatch.setattr(run, "lan_address", lambda: "192.168.1.108")
    monkeypatch.setattr(run, "network_info", lambda *args: "")
    run.phone_instructions(5173)
    output = capsys.readouterr().out
    assert "http://192.168.1.108:5173/" in output
    assert "sudo" not in output
