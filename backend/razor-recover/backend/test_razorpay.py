from app.razorpay.client import razorpay_client


print("Razorpay client initialized successfully")

print(
    razorpay_client.order.all()
)