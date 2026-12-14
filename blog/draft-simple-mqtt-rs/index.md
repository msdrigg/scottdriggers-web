---
slug: simple-mqtt-rs
title: A small MQTT client that keeps its place when a read is cancelled
authors: msdrigg
tags:
    - projects
    - rust
    - networking
---

I needed an MQTT client for a Rust service that already had a Tokio task responsible for shutdown and retries. My old implementation read from a message stream supplied by Paho. That worked, but it left the socket and the service's decisions in different places. I wanted one task to own the connection and decide when to receive a message, send a keepalive ping, or stop.

That became [simple-mqtt-rs](https://github.com/msdrigg/simple-mqtt-rs), a small MQTT 3.1.1 client. It is deliberately narrow: one owner, clean sessions, and QoS 0. The interesting part is what happens when a read is interrupted.

<!-- truncate -->

## The keepalive problem

Suppose the broker sends publications continuously. If I reset a timeout after every message, the timeout may never fire. I could keep hearing from the broker while it hears nothing from me. A ping therefore needs its own schedule, independent of incoming traffic.

Tokio's `select!` makes that straightforward: wait for the next message, the ping timer, or a shutdown signal. But `select!` drops the futures that lose the race. If the receive future has already read three bytes of an MQTT packet when the timer fires, those bytes cannot disappear. The next call must resume the same packet.

The client keeps the partial frame in its own buffer. It peeks at MQTT's remaining-length field, waits until the whole frame is available, and only then consumes the frame. Cancelling `receive()` leaves those bytes with the client. The next `receive()` continues where the previous one stopped. I added a test that cancels a read at every byte boundary of a sample publication and checks the resulting message.

## One task owns the connection

The application can keep a ping timer on a fixed deadline while it handles messages. Its task selects between `receive()`, the timer, and its shutdown signal. The repository README has a complete example, including connection setup.

## The boundaries I chose

The client uses `&mut self` for I/O. There is no background driver or application message queue. That makes ownership clear, but a slow message handler will also delay reads and pings. Expensive work belongs in another task with a bounded queue.

Publications and subscriptions use QoS 0, so a successful write is not a delivery guarantee. Sessions start clean, and the application must subscribe again after reconnecting. If missed messages matter, a client with durable sessions and QoS 1 or 2 is a better choice.

The default transport is plain TCP. A TLS configuration can supply a trust root and connect to the broker's TLS port. The client limits incoming packet size and closes the connection on malformed or oversized frames. Only `receive()` is designed to resume after cancellation; if a write is cancelled, the application should open a fresh connection.

The integration test starts a loopback TCP listener and exercises a complete session and a rejected reconnect, with no external broker. The crate is available as a [Git dependency](https://github.com/msdrigg/simple-mqtt-rs); publishing to the Cargo registry is disabled.
