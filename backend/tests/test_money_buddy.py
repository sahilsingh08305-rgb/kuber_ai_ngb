def test_money_buddy_chat_and_history(client, auth_headers):
    # 1. Suggested questions
    q_res = client.get("/api/v1/money-buddy/suggested-questions", headers=auth_headers)
    assert q_res.status_code == 200
    questions = q_res.json()
    assert len(questions) >= 3

    # 2. Get initial messages (creates default greeting)
    init_res = client.get("/api/v1/money-buddy/messages", headers=auth_headers)
    assert init_res.status_code == 200
    msgs = init_res.json()
    assert len(msgs) >= 1
    assert msgs[0]["role"] == "assistant"

    # 3. Send a question to Money Buddy
    chat_res = client.post("/api/v1/money-buddy/chat", json={
        "message": "Who owes me money?",
        "context": {"current_page": "/app/dashboard"}
    }, headers=auth_headers)
    assert chat_res.status_code == 200
    reply = chat_res.json()
    assert reply["role"] == "assistant"
    assert "content" in reply
    assert len(reply["content"]) > 10

    # 4. Clear chat history
    clear_res = client.delete("/api/v1/money-buddy/history", headers=auth_headers)
    assert clear_res.status_code == 200
    assert clear_res.json()["success"] is True

