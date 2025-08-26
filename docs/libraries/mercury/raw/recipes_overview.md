# Recipes

**Send an ACH payment**

This recipe will walk you through how to send an ACH payment using the Mercury API.

IN THIS RECIPE

1. Get the relevant information about your accounts
2. Set the appropriate request configuration
3. Use the Authorization header with your Mercury API token

•••

1. Get the relevant information about your recipients
2. Putting it all together and sending an ACH
3. Use a unique idempotency key for each request
4. Add the right data payload

💸Open Recipe

cURLPythonRubyNode

```
xxxxxxxxxx
```

1

```
curl --request GET \
```

2

```
  --url https://backend.mercury.com/api/v1/accounts \
```

3

```
  --header 'Accept: application/json' \
```

4

```
  --header 'Content-Type: application/json' \
```

5

```
  --header 'Authorization: Bearer <<apiKey>>'
```

6

```
​
```

7

```
-- Response:
```

8

```
​
```

9

```
{
```

10

```
    "accounts": [
```

11

```
        {
```

12

```
            "name": "Mercury Checking ••1218",
```

13

```
            "id": "4560b56a-3a08-11e9-a549-5b373eacd5d3",
```

14

```
      ...
```

15

```
        }
```

16

```
    ]
```

17

```
}
```

18

```
​
```

19

```
curl --request GET \
```

20

```
  --url https://backend.mercury.com/api/v1/recipients \
```

21

```
  --header 'Accept: application/json' \
```

22

```
  --header 'Content-Type: application/json' \
```

23

```
  --header 'Authorization: Bearer <<apiKey>>'
```

24

```
​
```

25

```
-- Response:
```

26

```
​
```

27

```
{
```

28

```
    "recipients": [
```

29

```
        {
```

30

```
            "id": "12aa6360-a2f1-11eb-848e-77e4dab1582d",
```

31

```
      ...
```

32

```
        }
```

33

```
    ],
```

34

```
    "total": 1
```

35

```
}
```

36

```
​
```

37

```
curl --request POST \
```

38

```
  --url https://backend.mercury.com/api/v1/account/4560b56a-3a08-11e9-a549-5b373eacd5d3/transactions \
```

39

```
  --header 'Accept: application/json' \
```

40

```
  --header 'Content-Type: application/json' \
```

41

```
  --header 'Authorization: Bearer <<apiKey>>' \
```

42

```
  --data '{
```

43

```
    "recipientId": "12aa6360-a2f1-11eb-848e-77e4dab1582d",
```

44

```
    "amount": 0.01,
```

45

```
    "paymentMethod": "ach",
```

46

```
    "idempotencyKey": "new-idempotency-key"
```

47

```
}'
```

- 💸

## Send an ACH payment

This recipe will walk you through how to send an ACH payment using the Mercury API.

7 Steps

Open Recipe

- 🏦

## Retrieve information about all of your accounts

2 Steps

Open Recipe

- 📑

## Retrieve information about all of your payment recipients

2 Steps

Open Recipe

- 📄

## Create a new payment recipient

3 Steps

Open Recipe